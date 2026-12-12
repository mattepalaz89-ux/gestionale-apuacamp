import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Member,
  AssociationProfile,
  CashTransaction,
  GoogleFormFieldConfig,
} from '../types';
import { exportMembersToCSV } from '../utils/export';
import {
  downloadEmptyExcelTemplate,
  readUploadedSpreadsheetRows,
  parseMembersFromRows,
  parseMembersFromGoogleFormResponses,
} from '../utils/csvExcelImporter';
import {
  createGoogleFormForActivity,
  fetchGoogleFormResponses,
  createAndPopulateSpreadsheet,
  updateMembersGoogleSheet,
} from '../services/googleWorkspace';
import { GoogleFormBuilderModal } from './GoogleFormBuilderModal';
import { MemberDataConsentModal } from './MemberDataConsentModal';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { isMemberFormEmailSent } from '../utils/finance';
import { todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { t, tPlural, type MessageKey } from '../i18n';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { DESKTOP_QUERY, useMediaQuery } from '../navigation/useMediaQuery';
import { MembersHeader } from '../members/MembersHeader';
import { MembersFormPanel } from '../members/MembersFormPanel';
import { MembersStatus } from '../members/MembersStatus';
import { MembersSection } from '../members/MembersSection';
import { confirmationSent, type MemberRowHandlers } from '../members/memberRow';
import { MemberPanel, type MemberPanelHandlers } from '../members/MemberPanel';
import { MemberForm } from '../members/MemberForm';
import { RenewCardForm } from '../members/RenewCardForm';
import { MembersRenewals } from '../members/MembersRenewals';
import { renewalFormFor, renewalTransaction, renewedMember, type RenewalFormValues } from '../members/renewal';
import {
  memberFormFrom,
  memberFromForm,
  newMemberForm,
  newMemberTransaction,
  type MemberFormValues,
} from '../members/memberForm';
import { SidePanel } from '../ui/SidePanel';
import {
  DEFAULT_MEMBER_SORT,
  MEMBERS_PAGE_SIZE,
  NO_MEMBER_FILTERS,
  cardTypeCounts,
  filterMembers,
  membersNeedingRenewal as findMembersNeedingRenewal,
  tessera365Count,
  type MemberFilters,
  type MemberSort,
} from '../members/registry';

/** Comandi che arrivano dalla ricerca delle funzioni (redesign 2b-5a, scelta 14). */
export type MemberRequestIntent = 'new-member' | 'open-members-form' | 'export-members';

/** Ultima richiesta eseguita: se la pagina si rimonta, non si riapplica. */
let lastMemberRequest = 0;

interface MembersViewProps {
  members: Member[];
  profile: AssociationProfile;
  googleUserEmail: string | null;
  onAddMember: (member: Omit<Member, 'id'>) => Member | void;
  onImportMembers: (members: Member[], mode: 'append' | 'replace') => void;
  onUpdateMember: (member: Member) => void;
  onDeleteMember: (id: string) => void;
  onUpdateProfile: (profile: AssociationProfile) => void;
  onAddTransaction: (tx: Omit<CashTransaction, 'id'>) => void;
  onSelectMemberForReceipt: (member: Member) => void;
  onOpenDigitalCardModal?: (member?: Member) => void;
  /** Comando dalla ricerca: il numero cambia a ogni richiesta (come Eventi e Cassa). */
  memberRequest?: { intent: MemberRequestIntent; seq: number } | null;
}

export const MembersView: React.FC<MembersViewProps> = ({
  members,
  profile,
  googleUserEmail,
  onAddMember,
  onImportMembers,
  onUpdateMember,
  onDeleteMember,
  onUpdateProfile,
  onAddTransaction,
  onSelectMemberForReceipt,
  onOpenDigitalCardModal,
  memberRequest = null,
}) => {
  // Elenco dei soci oppure vista Rinnovi e Tessera 365 (redesign 2b-5d).
  const [subView, setSubView] = useState<'registry' | 'renewals'>('registry');

  // Redesign 2b-5a: filtri, ordinamento e quanti soci mostrare (50 alla volta).
  const [filters, setFiltersState] = useState<MemberFilters>(NO_MEMBER_FILTERS);
  const [sort, setSortState] = useState<MemberSort>(DEFAULT_MEMBER_SORT);
  const [limit, setLimit] = useState(MEMBERS_PAGE_SIZE);
  const setFilters = (f: MemberFilters) => {
    setFiltersState(f);
    setLimit(MEMBERS_PAGE_SIZE);
  };
  const setSort = (next: MemberSort) => {
    setSortState(next);
    setLimit(MEMBERS_PAGE_SIZE);
  };
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const toast = useToast();
  const [isFormPanelOpen, setIsFormPanelOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [quickInfoMemberId, setQuickInfoMemberId] = useState<string | null>(null);
  const [consentModalMember, setConsentModalMember] = useState<Member | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [importBannerMsg, setImportBannerMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);
  const [isFormBuilderOpen, setIsFormBuilderOpen] = useState(false);
  const [customFormIdInput, setCustomFormIdInput] = useState(profile.membersGoogleFormId || '');

  const quickInfoMember = useMemo(
    () => (quickInfoMemberId ? members.find((m) => m.id === quickInfoMemberId) || null : null),
    [quickInfoMemberId, members]
  );


  const handleToggleFormEmailSent = (member: Member) => {
    const currentlySent = isMemberFormEmailSent(member);
    const nextSent = !currentlySent;
    onUpdateMember({
      ...member,
      signedFormEmailSent: nextSent,
      signedFormSentAt: nextSent
        ? member.signedFormSentAt || new Date().toLocaleDateString('it-IT')
        : undefined,
    });
  };

  // Rinnova tessera (redesign 2b-5d): il socio di cui si apre il pannello.
  const [renewalMember, setRenewalMember] = useState<Member | null>(null);

  const availableCardTypes = useMemo(() => {
    if (Array.isArray(profile.cardTypes) && profile.cardTypes.length > 0) {
      return profile.cardTypes;
    }
    return [
      { id: 'Gold', label: getInsuranceDisplayLabel('Gold', profile) },
      { id: 'Platinum', label: getInsuranceDisplayLabel('Platinum', profile) },
      { id: 'Summer', label: getInsuranceDisplayLabel('Summer', profile) },
      { id: 'Base', label: getInsuranceDisplayLabel('Base', profile) },
    ];
  }, [profile]);

  const availableAgeGroups = useMemo(() => {
    const base =
      Array.isArray(profile.ageGroups) && profile.ageGroups.length > 0
        ? [...profile.ageGroups]
        : [
            { id: '3-6', label: '3-6 anni' },
            { id: '6-11', label: '6-11 anni' },
            { id: '11-14', label: '11-14 anni' },
          ];
    if (
      profile.hasAdultMembers &&
      !base.some((g) => g.id.toLowerCase() === 'adulti')
    ) {
      base.push({ id: 'Adulti', label: 'Adulti (18+ anni)' });
    }
    return base;
  }, [profile.ageGroups, profile.hasAdultMembers]);

  // Helper to convert Member[] to 2D sheet rows for Google Sheets sync
  const buildMembersSheetRows = (list: Member[]): (string | number | boolean)[][] => [
    [
      'Nome Bimbo/a',
      'Data Nascita',
      'Luogo Nascita',
      'Gruppo',
      'CF Bimbo',
      'Residenza',
      'Genitore',
      'CF Genitore',
      'Telefono',
      'Email',
      'Num Tessera',
      'Pagata',
      'Scadenza',
      'Assicurazione',
      'Consenso Foto',
      'Allergie',
      'Note / Condizioni',
      'Mail Modulo Firma Inviata',
      'Modulo Firmato e Archiviato',
      'Tipo Validità',
    ],
    ...list.map((m) => [
      m.childName,
      m.birthDate,
      m.birthPlace,
      m.group,
      m.childFiscalCode,
      m.childAddress,
      m.parentName,
      m.parentFiscalCode,
      m.parentPhone,
      m.parentEmail,
      m.membershipCardNumber,
      m.isPaid ? 'SI' : 'NO',
      m.expiryDate,
      m.insuranceType,
      m.photoConsent ? 'SI' : 'NO',
      m.allergies,
      m.notesConditions,
      isMemberFormEmailSent(m) ? 'SI' : 'NO',
      m.formSignedAndArchived ? 'SI' : 'NO',
      m.cardValidityType === 'tessera_365' ? 'Tessera 365' : 'Solare (31/12)',
    ]),
  ];

  // Auto-sync to linked Google Sheet if configured
  const syncWithLinkedGoogleSheet = async (updatedList: Member[]) => {
    if (!googleUserEmail || !profile.membersGoogleSheetId) return;
    try {
      await updateMembersGoogleSheet(
        profile.membersGoogleSheetId,
        buildMembersSheetRows(updatedList)
      );
    } catch (e) {
      console.error('Background sheet sync warning:', e);
    }
  };

  // Soci mostrati nell'elenco: stesse regole di prima (src/members/registry.ts).
  const filteredMembers = useMemo(() => filterMembers(members, filters, sort), [members, filters, sort]);

  // Soci da rinnovare o senza tessera (vista Rinnovi).
  const membersNeedingRenewal = useMemo(() => findMembersNeedingRenewal(members), [members]);

  // Nuovo socio (redesign 2b-5c): stesse regole di prima in src/members/memberForm.ts.
  const handleAddMember = (v: MemberFormValues) => {
    const payload = memberFromForm(v, undefined, todayIso());
    const created = onAddMember(payload);
    const tx = newMemberTransaction(v, created ? created.id : undefined);
    if (tx) onAddTransaction(tx);
    setIsAddModalOpen(false);
    toast.show({ message: t('members.editor.savedNew', { name: payload.childName, date: payload.expiryDate }) });
  };

  // Modifica socio: aggiorna la scheda e il Foglio Google collegato, come prima.
  const handleSaveEditedMember = async (v: MemberFormValues) => {
    if (!editingMember) return;
    const updated: Member = { ...memberFromForm(v, editingMember, todayIso()), id: editingMember.id };
    onUpdateMember(updated);
    setEditingMember(null);
    toast.show({ message: t('members.editor.savedEdit', { name: updated.childName }) });
    await syncWithLinkedGoogleSheet(members.map((m) => (m.id === updated.id ? updated : m)));
  };

  // Rinnova tessera (redesign 2b-5d): stesse regole di prima in src/members/renewal.ts.
  const handleConfirmRenewal = async (v: RenewalFormValues) => {
    if (!renewalMember) return;
    const updated = renewedMember(renewalMember, v, profile, newId('ch'));
    onUpdateMember(updated);
    const tx = renewalTransaction(v, renewalMember);
    if (tx) onAddTransaction(tx);
    setRenewalMember(null);
    toast.show({ message: t('members.renew.saved', { name: updated.childName, date: updated.expiryDate }) });
    await syncWithLinkedGoogleSheet(members.map((m) => (m.id === updated.id ? updated : m)));
  };

  // Excel / CSV Upload
  const handleUploadExcelOrCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await readUploadedSpreadsheetRows(file);
      const parsed = parseMembersFromRows(rows);
      if (parsed.length === 0) {
        setImportBannerMsg({
          type: 'err',
          text: t('members.messages.importEmpty'),
        });
      } else {
        onImportMembers(parsed, 'append');
        await syncWithLinkedGoogleSheet([...parsed, ...members]);
        setImportBannerMsg({
          type: 'ok',
          text: tPlural('members.messages.importDone', parsed.length, { file: file.name }),
        });
      }
    } catch (err: any) {
      setImportBannerMsg({
        type: 'err',
        text: err?.message || t('members.messages.importError'),
      });
    } finally {
      e.target.value = '';
    }
  };

  // Create dedicated Google Form + Linked Google Sheet for Anagrafica Soci with customized fields
  const handleCreateAndLinkGoogleFormSoci = async (customParams?: {
    title: string;
    description: string;
    fields: GoogleFormFieldConfig[];
  }) => {
    if (!googleUserEmail) {
      setImportBannerMsg({
        type: 'err',
        text: t('members.messages.needsGoogleCreate'),
      });
      return;
    }

    const confirmed = confirm(
      'Vuoi generare nella cartella Google Drive "Gestionale ASD / 01_Anagrafica_Soci_e_Tessere":\n1) Il Modulo Google personalizzato con i campi scelti per l\'Anagrafica Soci\n2) Il File Google Sheets "Anagrafica_Soci" sincronizzato direttamente col gestionale?'
    );
    if (!confirmed) return;

    setIsSyncingGoogle(true);
    setImportBannerMsg(null);
    try {
      const createdForm = await createGoogleFormForActivity({
        title:
          customParams?.title || `Modulo Iscrizione & Anagrafica Soci - ${profile.name}`,
        description:
          customParams?.description ||
          'Compila i dati anagrafici del bambino/a e del genitore, indica eventuali bisogni speciali o allergie e scegli il livello assicurativo.',
        formType: 'tesseramento',
        customFields: customParams?.fields,
      });

      const createdSheet = await createAndPopulateSpreadsheet(
        `Anagrafica_Soci_${profile.name.replace(/\s+/g, '_')}_${profile.activeYear}`,
        [{ sheetTitle: 'Anagrafica_Soci', rows: buildMembersSheetRows(members) }],
        'anagrafica_soci'
      );

      const updatedProfile: AssociationProfile = {
        ...profile,
        membersGoogleFormId: createdForm.formId,
        membersGoogleFormUrl: createdForm.responderUri,
        membersGoogleSheetId: createdSheet.spreadsheetId,
        membersGoogleSheetUrl: createdSheet.spreadsheetUrl,
      };
      onUpdateProfile(updatedProfile);
      setCustomFormIdInput(createdForm.formId);
      setIsFormBuilderOpen(false);

      setImportBannerMsg({
        type: 'ok',
        text: t('members.messages.formCreated'),
      });
    } catch (err: any) {
      setImportBannerMsg({
        type: 'err',
        text: err?.message || t('members.messages.formError'),
      });
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  // Pull responses from the Google Form directly into Anagrafica Soci AND update the Google Sheet
  const handleSyncFromGoogleFormSoci = async () => {
    if (!googleUserEmail) {
      setImportBannerMsg({
        type: 'err',
        text: t('members.messages.needsGoogleSync'),
      });
      setIsFormPanelOpen(false);
      return;
    }

    const rawId = (customFormIdInput || profile.membersGoogleFormId || '').trim();
    if (!rawId) {
      setImportBannerMsg({
        type: 'err',
        text: t('members.messages.needsFormId'),
      });
      setIsFormPanelOpen(false);
      return;
    }

    // Extract formId if user pasted a full URL like https://docs.google.com/forms/d/12345/edit
    const matchUrl = rawId.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/);
    const formId = matchUrl ? matchUrl[1] : rawId;

    setIsSyncingGoogle(true);
    setImportBannerMsg(null);
    try {
      const formDataRes = await fetchGoogleFormResponses(formId);
      const { added, updatedCount } = parseMembersFromGoogleFormResponses(
        formDataRes.responses,
        members
      );

      if (added.length > 0) {
        onImportMembers(added, 'append');
      }

      const fullUpdatedList = [...added, ...members];

      // Also write directly into the user's Google Sheet on Drive (creating it if not yet created)
      let sheetUrl = profile.membersGoogleSheetUrl;
      let sheetId = profile.membersGoogleSheetId;
      if (sheetId) {
        sheetUrl = await updateMembersGoogleSheet(sheetId, buildMembersSheetRows(fullUpdatedList));
      } else {
        const createdSheet = await createAndPopulateSpreadsheet(
          `Anagrafica_Soci_${profile.name.replace(/\s+/g, '_')}_${profile.activeYear}`,
          [{ sheetTitle: 'Anagrafica_Soci', rows: buildMembersSheetRows(fullUpdatedList) }]
        );
        sheetId = createdSheet.spreadsheetId;
        sheetUrl = createdSheet.spreadsheetUrl;
      }

      onUpdateProfile({
        ...profile,
        membersGoogleFormId: formId,
        membersGoogleSheetId: sheetId,
        membersGoogleSheetUrl: sheetUrl,
      });

      setImportBannerMsg({
        type: 'ok',
        text: t('members.messages.syncDone', {
          title: formDataRes.formTitle,
          added: added.length,
          existing: updatedCount,
        }),
      });
    } catch (err: any) {
      setImportBannerMsg({
        type: 'err',
        text: err?.message || t('members.messages.syncError'),
      });
    } finally {
      setIsSyncingGoogle(false);
      setIsFormPanelOpen(false);
    }
  };

  // Copie dalla riga e dalla scheda (2b-5a scelta 13, 2b-5b scelta 5): esito nel messaggio in basso.
  const copyText = (text: string, done: MessageKey) => {
    const ok = () => toast.show({ message: t(done) });
    const failed = () => toast.show({ message: t('members.messages.copyFailed'), tone: 'danger' });
    if (!navigator.clipboard) {
      failed();
      return;
    }
    navigator.clipboard.writeText(text).then(ok, failed);
  };
  const copyFiscalCode = (m: Member) => copyText(m.childFiscalCode, 'members.messages.fiscalCopied');

  const rowHandlers: MemberRowHandlers = {
    onOpen: (m) => setQuickInfoMemberId(m.id),
    onEdit: (m) => setEditingMember({ ...m }),
    onRenew: (m) => setRenewalMember(m),
    onReceipt: (m) => {
      onUpdateMember({ ...m, confirmationEmailSent: true });
      onSelectMemberForReceipt(m);
    },
    onConsent: (m) => setConsentModalMember(m),
    onDigitalCard: onOpenDigitalCardModal ? (m) => onOpenDigitalCardModal(m) : undefined,
    onTogglePaid: (m) => onUpdateMember({ ...m, isPaid: !m.isPaid }),
    onToggleConfirmationEmail: (m) => onUpdateMember({ ...m, confirmationEmailSent: !confirmationSent(m) }),
    onToggleFormEmail: handleToggleFormEmailSent,
    onToggleFormSigned: (m) => onUpdateMember({ ...m, formSignedAndArchived: !m.formSignedAndArchived }),
    onCopyFiscalCode: copyFiscalCode,
  };

  // Scheda del socio (2b-5b): stesse azioni della riga, più copie ed "Elimina socio" con Annulla (in App).
  const panelHandlers: MemberPanelHandlers = {
    ...rowHandlers,
    onCopyText: (text, kind) =>
      copyText(text, kind === 'email' ? 'members.panel.emailCopied' : 'members.panel.parentFiscalCopied'),
    onDelete: (m) => onDeleteMember(m.id),
  };

  // Comandi dalla ricerca delle funzioni (una volta per richiesta).
  useEffect(() => {
    if (!memberRequest || memberRequest.seq <= lastMemberRequest) return;
    lastMemberRequest = memberRequest.seq;
    if (memberRequest.intent === 'new-member') {
      setSubView('registry');
      setIsAddModalOpen(true);
    } else if (memberRequest.intent === 'open-members-form') {
      setIsFormPanelOpen(true);
    } else {
      exportMembersToCSV(members, profile.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberRequest]);

  return (
    <div className="space-y-6">
      <MembersHeader
        view={subView}
        renewalCount={membersNeedingRenewal.length}
        membersCount={members.length}
        hasSheet={!!profile.membersGoogleSheetUrl}
        onNewMember={() => setIsAddModalOpen(true)}
        onToggleRenewals={() => setSubView((v) => (v === 'registry' ? 'renewals' : 'registry'))}
        onOpenForm={() => setIsFormPanelOpen(true)}
        onImportFile={handleUploadExcelOrCsv}
        onDownloadTemplate={() => downloadEmptyExcelTemplate('soci', profile.name, profile.activeYear)}
        onExportCsv={() => exportMembersToCSV(filteredMembers, profile.name)}
        onOpenSheet={() => window.open(profile.membersGoogleSheetUrl, '_blank', 'noopener')}
        onOpenDigitalCardDesigner={onOpenDigitalCardModal ? () => onOpenDigitalCardModal(members[0]) : undefined}
        onClearRegistry={() => setIsClearConfirmOpen(true)}
      />

      <MembersFormPanel
        open={isFormPanelOpen}
        formUrl={profile.membersGoogleFormUrl}
        formId={customFormIdInput}
        busy={isSyncingGoogle}
        onFormIdChange={setCustomFormIdInput}
        onSync={handleSyncFromGoogleFormSoci}
        onCustomize={() => {
          setIsFormPanelOpen(false);
          setIsFormBuilderOpen(true);
        }}
        onClose={() => setIsFormPanelOpen(false)}
      />

      <ConfirmDialog
        open={isClearConfirmOpen}
        tone="danger"
        title={t('members.clear.title')}
        description={tPlural('members.clear.description', members.length)}
        confirmLabel={t('members.clear.confirm')}
        onConfirm={() => {
          setIsClearConfirmOpen(false);
          onImportMembers([], 'replace');
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <input
        ref={importInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleUploadExcelOrCsv}
      />

      <MembersStatus status={importBannerMsg} onDismiss={() => setImportBannerMsg(null)} />

      {subView === 'renewals' && (
        <MembersRenewals
          members={members}
          isDesktop={isDesktop}
          profile={profile}
          handlers={rowHandlers}
          today={new Date()}
        />
      )}

      {subView === 'registry' && (
        <MembersSection
          total={members.length}
          rows={filteredMembers}
          isDesktop={isDesktop}
          filters={filters}
          sort={sort}
          cardTypes={availableCardTypes.map((ct) => ({ id: ct.id, label: getInsuranceDisplayLabel(ct.id, profile) }))}
          groups={availableAgeGroups}
          limit={limit}
          onShowMore={() => setLimit((l) => l + MEMBERS_PAGE_SIZE)}
          onFiltersChange={setFilters}
          onSortChange={setSort}
          handlers={rowHandlers}
          profile={profile}
          onNewMember={() => setIsAddModalOpen(true)}
          onImport={() => importInputRef.current?.click()}
          summary={{
            tessera365: tessera365Count(members),
            types: cardTypeCounts(
              members,
              availableCardTypes.map((ct) => ({ id: ct.id, label: getInsuranceDisplayLabel(ct.id, profile) })),
            ),
          }}
        />
      )}

      {/* Nuovo socio / Modifica socio (redesign 2b-5c): un solo modulo nel pannello laterale. */}
      <SidePanel open={isAddModalOpen} title={t('members.editor.newTitle')} onClose={() => setIsAddModalOpen(false)}>
        {isAddModalOpen && (
          <MemberForm
            initial={newMemberForm(todayIso())}
            isNew
            ageGroups={availableAgeGroups}
            cardTypes={availableCardTypes}
            profile={profile}
            today={todayIso()}
            onSubmit={handleAddMember}
            onCancel={() => setIsAddModalOpen(false)}
          />
        )}
      </SidePanel>
      <SidePanel
        open={editingMember !== null}
        title={t('members.editor.editTitle', { name: editingMember?.childName ?? '' })}
        onClose={() => setEditingMember(null)}
      >
        {editingMember && (
          <MemberForm
            key={editingMember.id}
            initial={memberFormFrom(editingMember, todayIso())}
            isNew={false}
            history={editingMember.cardHistory}
            ageGroups={availableAgeGroups}
            cardTypes={availableCardTypes}
            profile={profile}
            today={todayIso()}
            onSubmit={handleSaveEditedMember}
            onCancel={() => setEditingMember(null)}
          />
        )}
      </SidePanel>

      {/* Rinnova tessera (redesign 2b-5d): pannello laterale al posto del popup. */}
      <SidePanel
        open={renewalMember !== null}
        title={t('members.renew.title', { name: renewalMember?.childName ?? '' })}
        onClose={() => setRenewalMember(null)}
      >
        {renewalMember && (
          <RenewCardForm
            key={renewalMember.id}
            member={renewalMember}
            initial={renewalFormFor(renewalMember, profile, todayIso())}
            cardTypes={availableCardTypes}
            profile={profile}
            onSubmit={handleConfirmRenewal}
            onCancel={() => setRenewalMember(null)}
          />
        )}
      </SidePanel>

      {/* Scheda del socio (redesign 2b-5b): pannello laterale al posto del popup. */}
      <MemberPanel
        member={quickInfoMember}
        profile={profile}
        handlers={panelHandlers}
        onClose={() => setQuickInfoMemberId(null)}
      />


      {/* Modulo Riepilogo Dati, Consenso Foto & Privacy da Firmare (Download PDF + Invio Gmail) */}
      <MemberDataConsentModal
        isOpen={!!consentModalMember}
        onClose={() => setConsentModalMember(null)}
        member={
          consentModalMember
            ? members.find((m) => m.id === consentModalMember.id) || consentModalMember
            : null
        }
        profile={profile}
        onUpdateMember={(updated) => {
          onUpdateMember(updated);
          setConsentModalMember(updated);
        }}
        onUpdateProfile={onUpdateProfile}
      />

      {/* Custom Google Form Field Builder Modal */}
      <GoogleFormBuilderModal
        isOpen={isFormBuilderOpen}
        onClose={() => setIsFormBuilderOpen(false)}
        initialFormType="tesseramento"
        initialTitle={`Modulo Iscrizione & Anagrafica Soci ${profile.activeYear} - ${profile.name}`}
        initialDescription="Compila i dati anagrafici del partecipante e del genitore, indica in modo approfondito eventuali allergie o bisogni speciali e scegli la copertura assicurativa."
        profile={profile}
        googleUserEmail={googleUserEmail}
        onSaveStandardFieldsToProfile={(updatedFields) =>
          onUpdateProfile({ ...profile, formStandardFields: updatedFields })
        }
        onConfirmGenerateForm={async (params) => {
          await handleCreateAndLinkGoogleFormSoci(params);
        }}
        isGenerating={isSyncingGoogle}
      />
    </div>
  );
};

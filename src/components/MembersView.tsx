import React, { useEffect, useRef, useState, useMemo } from 'react';
import { CreditCard, CalendarCheck, ArrowUpDown, ArrowUp, ArrowDown, Eye } from 'lucide-react';
import {
  Member,
  EventBooking,
  InsuranceType,
  CardValidityType,
  AssociationProfile,
  PaymentMethod,
  CashTransaction,
  GoogleFormFieldConfig,
} from '../types';
import { exportMembersToCSV } from '../utils/export';
import {
  downloadEmptyExcelTemplate,
  readUploadedSpreadsheetRows,
  parseMembersFromRows,
  isTessera365Eligible,
  calculateCardExpiryDate,
  parseMembersFromGoogleFormResponses,
} from '../utils/csvExcelImporter';
import { parseAnyDate, diffDays } from '../utils/notifications';
import {
  createGoogleFormForActivity,
  fetchGoogleFormResponses,
  createAndPopulateSpreadsheet,
  updateMembersGoogleSheet,
} from '../services/googleWorkspace';
import { GoogleFormBuilderModal } from './GoogleFormBuilderModal';
import { MemberDataConsentModal } from './MemberDataConsentModal';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { TransactionDateSelector } from './TransactionDateSelector';
import {
  MemberSortField,
  SortDirection,
  sortMembersList,
  isMemberFormEmailSent,
} from '../utils/finance';
import { todayIso } from '../utils/dates';
import { membershipCardPrice, pendingCardNumberLabel } from '../utils/affiliation';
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
  nextMemberSort,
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
  bookings?: EventBooking[];
  transactions?: CashTransaction[];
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
  // Sub-view mode: 'registry' (Anagrafica Completa) vs 'renewals' (Sezione Nuove Tessere & Rinnovi / Tessera 365)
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
  const sortField: MemberSortField = sort.field;
  const sortDirection: SortDirection = sort.dir;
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

  // Primo tap ordina A->Z (asc), secondo tap sulla stessa colonna inverte Z->A (desc)
  const handleToggleSort = (field: MemberSortField) => setSort(nextMemberSort(field, sort));

  const renderSortIcon = (field: MemberSortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-70 inline ml-1" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-emerald-700 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-emerald-700 inline ml-1" />
    );
  };

  // Card Renewal / Issue Modal State
  const [renewalMember, setRenewalMember] = useState<Member | null>(null);
  const [renewIssueDate, setRenewIssueDate] = useState<string>(
    todayIso()
  );
  const [renewValidityType, setRenewValidityType] = useState<CardValidityType>('solare');
  const [renewCardNumber, setRenewCardNumber] = useState<string>('');
  const [renewInsurance, setRenewInsurance] = useState<InsuranceType>('Gold');
  const [renewIsPaid, setRenewIsPaid] = useState<boolean>(true);
  const [renewAmount, setRenewAmount] = useState<number>(20);
  const [renewMethod, setRenewMethod] = useState<PaymentMethod>('Bonifico');
  const [renewRecordCash, setRenewRecordCash] = useState<boolean>(true);
  const [renewCashDateMode, setRenewCashDateMode] = useState<'today' | 'custom'>('today');
  const [renewCashCustomDate, setRenewCashCustomDate] = useState<string>(
    todayIso()
  );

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

  // Open Renewal Modal for a Member
  const openRenewalModal = (member: Member) => {
    const todayDate = todayIso();
    const eligible365 = isTessera365Eligible(todayDate);
    const initialValType: CardValidityType = eligible365 ? 'tessera_365' : 'solare';

    setRenewalMember(member);
    setRenewIssueDate(todayDate);
    setRenewValidityType(initialValType);
    setRenewCardNumber('');
    setRenewInsurance(member.insuranceType || 'Gold');
    setRenewIsPaid(true);
    setRenewAmount(membershipCardPrice(profile, member.insuranceType));
    setRenewMethod('Bonifico');
    setRenewRecordCash(true);
    setRenewCashDateMode('today');
    setRenewCashCustomDate(todayDate);
  };

  // Confirm Renewal / New Card
  const handleConfirmRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewalMember) return;

    const eligible365 = isTessera365Eligible(renewIssueDate);
    const effectiveValidity: CardValidityType =
      renewValidityType === 'tessera_365' && eligible365 ? 'tessera_365' : 'solare';
    const computedExpiry = calculateCardExpiryDate(renewIssueDate, effectiveValidity);

    // Archive old card in history if present
    const previousHistory = renewalMember.cardHistory || [];
    const updatedHistory = renewalMember.membershipCardNumber
      ? [
          {
            id: newId('ch'),
            cardNumber: renewalMember.membershipCardNumber,
            issueDate: renewalMember.cardIssueDate || 'Storico',
            expiryDate: renewalMember.expiryDate || '-',
            validityType: renewalMember.cardValidityType || 'solare',
            insuranceType: renewalMember.insuranceType,
          },
          ...previousHistory,
        ]
      : previousHistory;

    const updatedMember: Member = {
      ...renewalMember,
      membershipCardNumber: renewCardNumber.trim() || pendingCardNumberLabel(profile),
      cardIssueDate: renewIssueDate,
      expiryDate: computedExpiry,
      cardValidityType: effectiveValidity,
      insuranceType: renewInsurance,
      isPaid: renewIsPaid,
      confirmationEmailSent: false,
      cardHistory: updatedHistory,
    };

    onUpdateMember(updatedMember);

    if (renewRecordCash && renewIsPaid && renewAmount > 0) {
      const txDate =
        renewCashDateMode === 'today'
          ? todayIso()
          : renewCashCustomDate;
      onAddTransaction({
        date: txDate,
        category: 'Tessere',
        income: renewAmount,
        expense: null,
        method: renewMethod,
        memberId: renewalMember.id,
        relatedMemberName: renewalMember.childName,
        description: `Rinnovo Tessera ${
          effectiveValidity === 'tessera_365' ? '365' : 'Annuale'
        } (${renewInsurance}) - ${renewalMember.childName}`,
      });
    }

    const nextList = members.map((m) => (m.id === updatedMember.id ? updatedMember : m));
    await syncWithLinkedGoogleSheet(nextList);

    setRenewalMember(null);
    setImportBannerMsg({
      type: 'ok',
      text: `Tessera rinnovata per ${updatedMember.childName}! Formula: ${
        effectiveValidity === 'tessera_365' ? 'Tessera 365 (12 mesi)' : 'Ordinaria 31/12'
      } — Nuova scadenza: ${computedExpiry}.`,
    });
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

  const getInsuranceBadgeClass = (type: InsuranceType) => {
    switch (type) {
      case 'Platinum':
        return 'text-purple-800 bg-purple-50 border-purple-200';
      case 'Gold':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'Summer':
        return 'text-emerald-800 bg-emerald-50 border-emerald-200';
      case 'Base':
      default:
        return 'text-slate-700 bg-slate-100 border-slate-200';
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
    onRenew: (m) => openRenewalModal(m),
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

  const renewEligible365 = isTessera365Eligible(renewIssueDate);

  return (
    <div className="space-y-5">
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

      {/* =====================================================================
          SUBVIEW 2: SEZIONE NUOVE TESSERE, RINNOVI & OPZIONE "TESSERA 365"
         ===================================================================== */}
      {subView === 'renewals' && (
        <div className="space-y-5">
          {/* Explanation & Quick Issue Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-emerald-600" />
                Emissione Tessere, Rinnovi & Formula &quot;Tessera 365&quot;
              </h3>
              <div className="flex items-center gap-3 shrink-0">
                <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
                  <span className="text-slate-600 block text-[10px] uppercase font-bold">
                    Tessere 365 Attive
                  </span>
                  <span className="font-mono font-bold text-emerald-800 text-base">
                    {members.filter((m) => m.cardValidityType === 'tessera_365').length}
                  </span>
                </div>
                <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs">
                  <span className="text-slate-600 block text-[10px] uppercase font-bold">
                    Da Rinnovare / In Scadenza
                  </span>
                  <span className="font-mono font-bold text-amber-800 text-base">
                    {membersNeedingRenewal.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Table of members to renew or all members */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                    <th
                      onClick={() => handleToggleSort('childName')}
                      className="py-3 px-4 cursor-pointer hover:bg-slate-100 hover:text-slate-900 select-none transition-colors"
                    >
                      Socio & Codice Fiscale {renderSortIcon('childName')}
                    </th>
                    <th
                      onClick={() => handleToggleSort('parentName')}
                      className="py-3 px-4 cursor-pointer hover:bg-slate-100 hover:text-slate-900 select-none transition-colors"
                    >
                      Genitore & Email {renderSortIcon('parentName')}
                    </th>
                    <th
                      onClick={() => handleToggleSort('membershipCardNumber')}
                      className="py-3 px-4 cursor-pointer hover:bg-slate-100 hover:text-slate-900 select-none transition-colors"
                    >
                      Tessera Attuale {renderSortIcon('membershipCardNumber')}
                    </th>
                    <th
                      onClick={() => handleToggleSort('cardValidityType')}
                      className="py-3 px-4 cursor-pointer hover:bg-slate-100 hover:text-slate-900 select-none transition-colors"
                    >
                      Formula Validità {renderSortIcon('cardValidityType')}
                    </th>
                    <th
                      onClick={() => handleToggleSort('expiryDate')}
                      className="py-3 px-4 text-center cursor-pointer hover:bg-slate-100 hover:text-slate-900 select-none transition-colors"
                    >
                      Scadenza Attuale {renderSortIcon('expiryDate')}
                    </th>
                    <th
                      onClick={() => handleToggleSort('isPaid')}
                      className="py-3 px-4 text-center cursor-pointer hover:bg-slate-100 hover:text-slate-900 select-none transition-colors"
                    >
                      Stato {renderSortIcon('isPaid')}
                    </th>
                    <th className="py-3 px-4 text-right">Azione Rinnovo / Nuova Tessera</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nessun socio presente in anagrafica. Importa un file Excel/CSV o aggiungi un
                        nuovo socio.
                      </td>
                    </tr>
                  ) : (
                    sortMembersList(members, sortField, sortDirection).map((m) => {
                      const exp = parseAnyDate(m.expiryDate);
                      const days = exp ? diffDays(exp) : -1;
                      const isExpired = days < 0;
                      const isExpiring = days >= 0 && days <= 60;

                      return (
                        <tr key={m.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setQuickInfoMemberId(m.id)}
                              className="font-bold text-slate-900 hover:text-emerald-700 hover:underline text-left flex items-center gap-1.5"
                              title="Clicca per aprire la Scheda Rapida Socio con tutte le informazioni"
                            >
                              <span>{m.childName}</span>
                              <Eye className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-slate-800 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                CF: {m.childFiscalCode || 'Non inserito'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{m.parentName || '-'}</div>
                            {m.parentEmail && (
                              <div className="text-[11px] text-slate-600 font-mono truncate max-w-[200px]">
                                {m.parentEmail}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-800">
                            {m.membershipCardNumber || (
                              <span className="text-rose-600 italic">Da assegnare</span>
                            )}{' '}
                            <span
                              className={`ml-1 px-1.5 py-0.5 rounded-sm text-[10px] border ${getInsuranceBadgeClass(
                                m.insuranceType
                              )}`}
                            >
                              {getInsuranceDisplayLabel(m.insuranceType, profile)}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {m.cardValidityType === 'tessera_365' ? (
                              <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-semibold text-[10px]">
                                Tessera 365 (12 mesi)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-medium">
                                Solare (31 Dicembre)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center font-mono">
                            {m.expiryDate || 'N/D'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {isExpired || !m.isPaid ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[10px]">
                                {isExpired ? 'Scaduta' : 'Non pagata'}
                              </span>
                            ) : isExpiring ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[10px]">
                                Scade tra {days} gg
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                                Attiva ✓
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setQuickInfoMemberId(m.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors"
                                title="Apri Scheda Rapida Socio in un clic"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Info</span>
                              </button>
                              {onOpenDigitalCardModal && (
                                <button
                                  type="button"
                                  onClick={() => onOpenDigitalCardModal(m)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition-colors"
                                  title="Genera e invia la Tessera Digitale del socio"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Tessera Digitale</span>
                                </button>
                              )}
                              <button
                                onClick={() => openRenewalModal(m)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shadow-2xs"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Inserisci Nuova Tessera / Rinnova</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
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

      {/* =====================================================================
          MODAL 2: INSERIMENTO NUOVA TESSERA / RINNOVO (CON OPZIONE "TESSERA 365")
         ===================================================================== */}
      {renewalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  Nuova Tessera / Rinnovo per {renewalMember.childName}
                </h3>
                <p className="text-xs text-slate-500">
                  Tessera precedente: {renewalMember.membershipCardNumber || 'Nessuna'} (Scad.{' '}
                  {renewalMember.expiryDate || 'n/d'})
                </p>
              </div>
              <button
                onClick={() => setRenewalMember(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmRenewal} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Data Emissione / Rinnovo *
                  </label>
                  <input
                    type="date"
                    required
                    value={renewIssueDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setRenewIssueDate(nextDate);
                      if (!isTessera365Eligible(nextDate) && renewValidityType === 'tessera_365') {
                        setRenewValidityType('solare');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Nuovo Numero Tessera US ACLI
                  </label>
                  <input
                    type="text"
                    placeholder="Es. 27PC00150"
                    value={renewCardNumber}
                    onChange={(e) => setRenewCardNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>

              {/* Opzione Tessera 365 vs Solare */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <label className="block text-slate-800 font-bold">
                  Formula di Scadenza Tessera *
                </label>

                <label className="flex items-start gap-2.5 p-2.5 bg-white rounded-lg border border-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    name="validityType"
                    checked={renewValidityType === 'solare'}
                    onChange={() => setRenewValidityType('solare')}
                    className="mt-0.5 text-emerald-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Tessera Ordinaria Solare (Scadenza 31 Dicembre)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Scade il{' '}
                      <strong className="font-mono text-slate-800">
                        {calculateCardExpiryDate(renewIssueDate, 'solare')}
                      </strong>
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-2.5 rounded-lg border ${
                    renewEligible365
                      ? 'bg-white border-purple-200 cursor-pointer'
                      : 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="radio"
                    name="validityType"
                    disabled={!renewEligible365}
                    checked={renewValidityType === 'tessera_365' && renewEligible365}
                    onChange={() => setRenewValidityType('tessera_365')}
                    className="mt-0.5 text-purple-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span>Opzione "Tessera 365" (Stesso giorno dell'anno successivo)</span>
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-purple-100 text-purple-800 font-bold">
                        Dal 1° Settembre
                      </span>
                    </div>
                    {renewEligible365 ? (
                      <div className="text-[11px] text-purple-800 mt-0.5">
                        Attivabile! Scadrà il{' '}
                        <strong className="font-mono">
                          {calculateCardExpiryDate(renewIssueDate, 'tessera_365')}
                        </strong>{' '}
                        (365 giorni).
                      </div>
                    ) : (
                      <div className="text-[11px] text-rose-700 mt-0.5">
                        La data selezionata ({renewIssueDate}) è antecedente al 1° Settembre.
                        L'opzione "Tessera 365" è selezionabile solo per emissioni dal 1° Settembre
                        al 31 Dicembre.
                      </div>
                    )}
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Assicurazione Scelta
                  </label>
                  <select
                    value={renewInsurance}
                    onChange={(e) => setRenewInsurance(e.target.value as InsuranceType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    {availableCardTypes.map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {getInsuranceDisplayLabel(ct.id, profile)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Quota (€)</label>
                  <input
                    type="number"
                    step="1"
                    value={renewAmount}
                    onChange={(e) => setRenewAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Canale</label>
                  <select
                    value={renewMethod}
                    onChange={(e) => setRenewMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Bonifico">Bonifico</option>
                    <option value="Contanti">Contanti</option>
                    <option value="POS">POS</option>
                    <option value="Paypal">Paypal</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={renewIsPaid}
                    onChange={(e) => setRenewIsPaid(e.target.checked)}
                    className="rounded-sm border-slate-300 text-emerald-600"
                  />
                  <span>Quota pagata</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={renewRecordCash}
                    onChange={(e) => setRenewRecordCash(e.target.checked)}
                    className="rounded-sm border-slate-300 text-emerald-600"
                  />
                  <span>Registra incasso automaticamente nel Flusso di Cassa</span>
                </label>
              </div>

              {renewRecordCash && renewIsPaid && (
                <TransactionDateSelector
                  mode={renewCashDateMode}
                  customDate={renewCashCustomDate}
                  onChangeMode={setRenewCashDateMode}
                  onChangeCustomDate={setRenewCashCustomDate}
                  label="Data di registrazione nel Flusso di Cassa per la quota tessera:"
                  idPrefix="members-renew-cash"
                />
              )}

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenewalMember(null)}
                  className="px-4 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg font-medium"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold shadow-xs"
                >
                  Conferma Nuova Tessera / Rinnovo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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

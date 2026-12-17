// Pacchetto D-7 — finestra Tessera digitale (inventario §6 TDG-01…TDG-05), al posto di DigitalMemberCardModal.
// Due modi: «Tessera del socio» (scelta del socio, numero, assicurazione, scadenza, scarica e invia) e
// «Modello della tessera» (posizioni, stemma e sfondo, nomi delle assicurazioni, salvati subito).
import { useState, type JSX } from 'react';
import { Download, Image as ImageIcon, Mail, MessageCircle, Save } from 'lucide-react';
import type { AssociationProfile, DigitalCardFieldId, Member } from '../types';
import {
  exportDigitalCardToPdf,
  exportDigitalCardToPng,
  getInsuranceDisplayLabel,
  resolveDigitalCardConfig,
  resolveInsuranceTypeLabels,
} from '../utils/digitalCard';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { useToast } from '../ui/Toast';
import { t } from '../i18n';
import { MemberPicker } from '../members/MemberPicker';
import { cardMailtoHref, cardWhatsappHref, sampleCardMember } from './digitalCardPanel';
import {
  cardOverridesFor,
  expiryToStore,
  memberCardChanged,
  patchCardConfig,
  updateCardField,
  type CardOverrides,
} from './digitalCardDesign';
import { DigitalCardPreview, type PlaceMode } from './DigitalCardPreview';
import { DigitalCardDesigner } from './DigitalCardDesigner';

export type DigitalCardMode = 'card' | 'design';

export interface DigitalCardPanelProps {
  onClose(): void;
  mode: DigitalCardMode;
  memberId?: string;
  members: Member[];
  profile: AssociationProfile;
  onChangeProfile(
    label: string,
    update: (p: AssociationProfile) => AssociationProfile,
    options?: { recordUndo?: boolean },
  ): void;
  onChangeMember(label: string, id: string, update: (m: Member) => Member): void;
}

const SEGMENT_CLASS =
  'inline-flex min-h-11 flex-1 items-center justify-center rounded-control px-3 text-sm font-medium';
const GROUP_CLASS = 'flex flex-col gap-4 rounded-card border border-border p-4';
const LINK_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border-strong bg-surface px-4 ' +
  'text-base font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

export function DigitalCardPanel(props: DigitalCardPanelProps): JSX.Element {
  const { members, profile } = props;
  const toast = useToast();
  const label = t('cards.digital.saveLabel');
  const [mode, setMode] = useState<DigitalCardMode>(props.mode);
  const [memberId, setMemberId] = useState(props.memberId ?? '');
  const chosen = memberId ? members.find((m) => m.id === memberId) : undefined;
  const [overrides, setOverrides] = useState<CardOverrides>(() =>
    cardOverridesFor(chosen ?? sampleCardMember(profile.activeYear), profile.activeYear),
  );
  const [fieldId, setFieldId] = useState<DigitalCardFieldId>('memberName');
  const [placeMode, setPlaceMode] = useState<PlaceMode>('field');
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null);

  // Nel modello si vede la tessera del socio scelto, altrimenti del primo; senza soci, una d'esempio.
  const previewMember = chosen ?? (mode === 'design' ? members[0] : undefined) ?? sampleCardMember(profile.activeYear);
  const previewOverrides = chosen ? overrides : cardOverridesFor(previewMember, profile.activeYear);
  const isSample = previewMember.id === 'sample-member';
  const insuranceLabel = getInsuranceDisplayLabel(previewMember.insuranceType, profile, previewOverrides.insurance);
  const share = { cardNumber: previewOverrides.cardNumber, insurance: insuranceLabel, expiry: previewOverrides.expiry };
  const cfg = resolveDigitalCardConfig(profile);
  const field = cfg.fields.find((f) => f.id === fieldId) || cfg.fields[0];

  const change = (update: (p: AssociationProfile) => AssociationProfile, options?: { recordUndo?: boolean }) =>
    props.onChangeProfile(label, update, options);

  const pickMember = (id: string) => {
    setMemberId(id);
    const m = members.find((x) => x.id === id);
    if (m) setOverrides(cardOverridesFor(m, profile.activeYear));
  };

  const saveToMember = () => {
    if (!chosen) return;
    const before = { membershipCardNumber: chosen.membershipCardNumber, expiryDate: chosen.expiryDate };
    const next = overrides;
    props.onChangeMember(label, chosen.id, (m) => ({
      ...m,
      membershipCardNumber: next.cardNumber,
      expiryDate: expiryToStore(next.expiry),
    }));
    toast.show({
      message: t('cards.digital.savedToMember', { name: chosen.childName }),
      tone: 'success',
      undo: () => props.onChangeMember(label, chosen.id, (m) => ({ ...m, ...before })),
    });
  };

  const download = async (kind: 'pdf' | 'png') => {
    setExporting(kind);
    try {
      const options = {
        member: previewMember,
        profile,
        config: cfg,
        customOverrides: {
          cardNumber: previewOverrides.cardNumber,
          insuranceLabel: previewOverrides.insurance || undefined,
          expiryDate: previewOverrides.expiry,
        },
      };
      if (kind === 'pdf') await exportDigitalCardToPdf(options);
      else await exportDigitalCardToPng(options);
      toast.show({
        message: t(kind === 'pdf' ? 'cards.digital.download.pdfDone' : 'cards.digital.download.pngDone', {
          name: previewMember.childName,
        }),
        tone: 'success',
      });
    } catch {
      toast.show({ message: t('cards.digital.download.error'), tone: 'danger' });
    } finally {
      setExporting(null);
    }
  };

  const place = (x: number, y: number) => {
    if (placeMode === 'logo') change((p) => patchCardConfig(p, { logoXPercent: x, logoYPercent: y }));
    else if (placeMode === 'qr') change((p) => patchCardConfig(p, { qrXPercent: x, qrYPercent: y }));
    else change((p) => updateCardField(p, field.id, { xPercent: x, yPercent: y }));
  };

  const pickField = (id: DigitalCardFieldId) => {
    setFieldId(id);
    setPlaceMode('field');
  };

  const footer =
    mode === 'card' ? (
      <>
        <Button
          id="btn-download-digital-card-pdf"
          icon={Download}
          loading={exporting === 'pdf'}
          disabled={exporting !== null || isSample}
          onClick={() => void download('pdf')}
        >
          {t(exporting === 'pdf' ? 'cards.digital.download.working' : 'cards.digital.download.pdf')}
        </Button>
        <Button
          id="btn-download-digital-card-png"
          variant="secondary"
          icon={ImageIcon}
          loading={exporting === 'png'}
          disabled={exporting !== null || isSample}
          onClick={() => void download('png')}
        >
          {t(exporting === 'png' ? 'cards.digital.download.working' : 'cards.digital.download.png')}
        </Button>
      </>
    ) : undefined;

  return (
    <SidePanel open title={t('cards.digital.title')} size="wide" onClose={props.onClose} footer={footer}>
      <div id="digital-member-card-modal" className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {t('cards.digital.subtitle', { name: profile.name, year: profile.activeYear })}
          </p>
          <div
            role="group"
            aria-label={t('cards.digital.modes.label')}
            className="flex gap-1 rounded-control bg-surface-muted p-1 sm:max-w-md"
          >
            {(['card', 'design'] as const).map((m) => (
              <button
                key={m}
                id={`btn-digital-card-mode-${m}`}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`${SEGMENT_CLASS} ${mode === m ? 'bg-surface text-foreground' : 'text-muted-foreground'}`}
              >
                {t(m === 'card' ? 'cards.digital.modes.card' : 'cards.digital.modes.design')}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <section className="flex flex-col gap-3 lg:sticky lg:top-0" aria-label={t('cards.digital.preview')}>
            {mode === 'design' && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium text-foreground">{t('cards.digital.place.label')}</p>
                <div className="flex flex-wrap gap-1 rounded-control bg-surface-muted p-1">
                  {(['field', 'logo', 'qr'] as const).map((m) => (
                    <button
                      key={m}
                      id={`btn-card-place-${m}`}
                      type="button"
                      aria-pressed={placeMode === m}
                      onClick={() => setPlaceMode(m)}
                      className={`${SEGMENT_CLASS} ${placeMode === m ? 'bg-surface text-foreground' : 'text-muted-foreground'}`}
                    >
                      {m === 'field'
                        ? t('cards.digital.place.field', { name: field.label })
                        : t(m === 'logo' ? 'cards.digital.place.logo' : 'cards.digital.place.qr')}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <DigitalCardPreview
              member={previewMember}
              profile={profile}
              overrides={previewOverrides}
              label={t('cards.digital.previewCard', { name: previewMember.childName })}
              placing={
                mode === 'design'
                  ? {
                      mode: placeMode,
                      fieldId: field.id,
                      onPickField: pickField,
                      onPickMode: setPlaceMode,
                      onPlace: place,
                    }
                  : undefined
              }
            />
            {mode === 'card' && isSample && (
              <p className="text-sm text-muted-foreground">
                {t(members.length === 0 ? 'cards.digital.emptyRegistry' : 'cards.digital.sample')}
              </p>
            )}
          </section>

          {mode === 'card' ? (
            <section className="flex flex-col gap-4" aria-label={t('cards.digital.modes.card')}>
              <div className={GROUP_CLASS}>
                {members.length > 0 && (
                  <Field id="input-digital-card-member" label={t('cards.digital.member')}>
                    {(control) => (
                      <MemberPicker
                        control={control}
                        members={members}
                        value={memberId}
                        onChange={pickMember}
                        optionLabel={(m) => `${m.childName} (${m.membershipCardNumber || '—'})`}
                      />
                    )}
                  </Field>
                )}
                {chosen && (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field id="input-digital-card-number" label={t('cards.digital.number')}>
                        {(control) => (
                          <input
                            {...control}
                            type="text"
                            value={overrides.cardNumber}
                            onChange={(e) => setOverrides((o) => ({ ...o, cardNumber: e.target.value }))}
                            className={CONTROL_CLASS}
                          />
                        )}
                      </Field>
                      <Field
                        id="input-digital-card-expiry"
                        label={t('cards.digital.expiry')}
                        hint={t('cards.digital.expiryHint')}
                      >
                        {(control) => (
                          <input
                            {...control}
                            type="text"
                            inputMode="numeric"
                            value={overrides.expiry}
                            onChange={(e) => setOverrides((o) => ({ ...o, expiry: e.target.value }))}
                            className={CONTROL_CLASS}
                          />
                        )}
                      </Field>
                    </div>
                    {memberCardChanged(chosen, overrides, profile.activeYear) && (
                      <div>
                        <Button
                          id="btn-digital-card-save-member"
                          variant="secondary"
                          icon={Save}
                          onClick={saveToMember}
                        >
                          {t('cards.digital.saveToMember')}
                        </Button>
                      </div>
                    )}
                    <Field
                      id="input-digital-card-insurance-override"
                      label={t('cards.digital.insurance')}
                      hint={t('cards.digital.insuranceHint', {
                        label: resolveInsuranceTypeLabels(profile)[chosen.insuranceType] ?? chosen.insuranceType,
                      })}
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={overrides.insurance}
                          onChange={(e) => setOverrides((o) => ({ ...o, insurance: e.target.value }))}
                          className={CONTROL_CLASS}
                        />
                      )}
                    </Field>
                  </>
                )}
              </div>

              {chosen && (
                <div className="flex flex-wrap gap-2">
                  <a id="btn-digital-card-email" href={cardMailtoHref(chosen, profile, share)} className={LINK_CLASS}>
                    <Icon icon={Mail} />
                    {t('cards.digital.email')}
                  </a>
                  <a
                    id="btn-digital-card-whatsapp"
                    href={cardWhatsappHref(chosen, profile, share)}
                    target="_blank"
                    rel="noreferrer"
                    className={LINK_CLASS}
                  >
                    <Icon icon={MessageCircle} />
                    {t('cards.digital.whatsapp')}
                  </a>
                </div>
              )}
            </section>
          ) : (
            <DigitalCardDesigner profile={profile} onChange={change} fieldId={field.id} onPickField={pickField} />
          )}
        </div>
      </div>
    </SidePanel>
  );
}

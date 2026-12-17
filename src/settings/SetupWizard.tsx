// Configurazione guidata dell'associazione in 4 passi (redesign D-8, WIZ-01). Salva solo i campi cambiati, con «Annulla».
import { useEffect, useRef, useState, type JSX, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import type {
  AgeGroupConfig,
  AssociationProfile,
  CardTypeConfig,
  CashCategoryConfig,
  EventCategoryConfig,
} from '../types';
import { SidePanel } from '../ui/SidePanel';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useToast } from '../ui/Toast';
import { currentYear } from '../utils/dates';
import { t } from '../i18n';
import {
  pickProfile,
  selectDeadlinePreset,
  setAdultMembers,
  wizardDraftFrom,
  wizardPatch,
  type DeadlinePreset,
} from './setupWizard';

export interface SetupWizardProps {
  open: boolean;
  profile: AssociationProfile;
  onClose: () => void;
  /** Applica la modifica al profilo più recente (due persone sullo stesso account). */
  onChangeProfile: (label: string, update: (profile: AssociationProfile) => AssociationProfile) => void;
}

const STEPS = ['association', 'affiliation', 'cards', 'categories'] as const;
type Step = (typeof STEPS)[number];

/** Ogni ente compare con lo stesso peso: l'associazione sceglie il suo o lo scrive. */
const AFFILIATION_SUGGESTIONS = [
  'Affiliata US ACLI',
  'Affiliata CSEN',
  'Affiliata UISP',
  'Affiliata AICS',
  'Affiliata ASI',
  'Affiliata OPES',
  'Affiliata CSI',
  'Federazione Sportiva (FSN)',
  'Associazione Autonoma / Non Affiliata',
];

const SEGMENT_CLASS = 'inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium';
const CHIP_CLASS = 'inline-flex min-h-11 items-center rounded-control border border-border px-3 text-sm';

function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  hint,
}: {
  label: string;
  value: string | number | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'email' | 'tel' | 'number';
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(control) => (
        <input
          {...control}
          type={type}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={CONTROL_CLASS}
        />
      )}
    </Field>
  );
}

function CheckRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-card border border-border p-3">
      <input
        type="checkbox"
        className="mt-1 size-4 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="flex flex-col gap-1">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

/** Elenco modificabile (tessere, gruppi, categorie): una riga per voce, «Togli» se ce n'è più di una. */
function ListSection<T>({
  title,
  hint,
  items,
  addLabel,
  onAdd,
  onRemove,
  nameOf,
  renderRow,
}: {
  title: string;
  hint: string;
  items: T[];
  addLabel: string;
  onAdd: () => void;
  onRemove: (index: number) => void;
  nameOf: (item: T) => string;
  renderRow: (item: T, index: number) => ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <Button variant="secondary" size="sm" icon={Plus} onClick={onAdd}>
          {addLabel}
        </Button>
      </div>
      <ul className="flex flex-col gap-3">
        {items.map((item, index) => (
          <li key={index} className="flex items-end gap-2 rounded-card border border-border p-3">
            <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-3">{renderRow(item, index)}</div>
            {items.length > 1 && (
              <IconButton
                icon={Trash2}
                label={t('settings.wizard.remove', { name: nameOf(item) })}
                onClick={() => onRemove(index)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SetupWizard({ open, profile, onClose, onChangeProfile }: SetupWizardProps): JSX.Element {
  const toast = useToast();
  const [step, setStep] = useState<Step>('association');
  const [draft, setDraft] = useState<AssociationProfile>(() => wizardDraftFrom(profile));
  const tabRefs = useRef<Partial<Record<Step, HTMLButtonElement | null>>>({});

  // La bozza riparte dal profilo di adesso a ogni apertura (non mentre è aperta: non si perde quello che scrivi).
  useEffect(() => {
    if (open) {
      setDraft(wizardDraftFrom(profile));
      setStep('association');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = <K extends keyof AssociationProfile>(key: K, value: AssociationProfile[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setList = <K extends 'cardTypes' | 'ageGroups' | 'cashCategories' | 'eventCategories'>(
    key: K,
    update: (list: NonNullable<AssociationProfile[K]>) => NonNullable<AssociationProfile[K]>,
  ) => setDraft((d) => ({ ...d, [key]: update((d[key] ?? []) as NonNullable<AssociationProfile[K]>) }));
  const patchAt = <T,>(list: T[], index: number, patch: Partial<T>): T[] =>
    list.map((item, i) => (i === index ? { ...item, ...patch } : item));
  const without = <T,>(list: T[], index: number): T[] => list.filter((_, i) => i !== index);

  const index = STEPS.indexOf(step);
  const goTo = (next: Step) => {
    setStep(next);
    tabRefs.current[next]?.focus();
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    let next: Step | null = null;
    if (e.key === 'ArrowRight') next = STEPS[(index + 1) % STEPS.length];
    else if (e.key === 'ArrowLeft') next = STEPS[(index - 1 + STEPS.length) % STEPS.length];
    else if (e.key === 'Home') next = STEPS[0];
    else if (e.key === 'End') next = STEPS[STEPS.length - 1];
    if (!next) return;
    e.preventDefault();
    goTo(next);
  };

  const save = () => {
    const patch = wizardPatch(profile, draft);
    const keys = Object.keys(patch) as (keyof AssociationProfile)[];
    const before = pickProfile(profile, keys);
    onChangeProfile(t('settings.wizard.title'), (p) => ({ ...p, ...patch }));
    toast.show({
      message: keys.length > 2 ? t('settings.wizard.saved') : t('settings.wizard.unchanged'),
      tone: 'success',
      undo: () => onChangeProfile(t('settings.wizard.undone'), (p) => ({ ...p, ...before })),
    });
    onClose();
  };

  const cardTypes = draft.cardTypes ?? [];
  const ageGroups = draft.ageGroups ?? [];
  const cashCategories = draft.cashCategories ?? [];
  const eventCategories = draft.eventCategories ?? [];
  const preset: DeadlinePreset = draft.deadlinePreset === 'us_acli' ? 'us_acli' : 'asd_generica';

  const footer = (
    <>
      {index > 0 ? (
        <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(STEPS[index - 1])}>
          {t('settings.wizard.back')}
        </Button>
      ) : (
        !profile.onboardingCompleted && (
          <Button variant="ghost" onClick={onClose}>
            {t('settings.wizard.later')}
          </Button>
        )
      )}
      <div className="ml-auto flex flex-wrap gap-2">
        {index < STEPS.length - 1 && (
          <Button variant="secondary" icon={ArrowRight} onClick={() => setStep(STEPS[index + 1])}>
            {t('settings.wizard.next')}
          </Button>
        )}
        <Button icon={Check} onClick={save}>
          {t('settings.wizard.save')}
        </Button>
      </div>
    </>
  );

  return (
    <SidePanel open={open} size="wide" title={t('settings.wizard.title')} onClose={onClose} footer={footer}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t('settings.wizard.stepOf', { step: index + 1 })}</p>
        <div
          role="tablist"
          aria-label={t('settings.wizard.stepsLabel')}
          className="flex flex-wrap gap-1 border-b border-border pb-2"
        >
          {STEPS.map((key, i) => (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[key] = el;
              }}
              id={`tab-wizard-step-${i + 1}`}
              type="button"
              role="tab"
              aria-selected={step === key}
              aria-controls="panel-wizard-step"
              tabIndex={step === key ? 0 : -1}
              onClick={() => setStep(key)}
              onKeyDown={onTabKey}
              className={`${SEGMENT_CLASS} ${step === key ? 'bg-primary text-on-primary' : 'text-foreground'}`}
            >
              {t(`settings.wizard.steps.${key}`)}
            </button>
          ))}
        </div>

        <div
          id="panel-wizard-step"
          role="tabpanel"
          aria-labelledby={`tab-wizard-step-${index + 1}`}
          className="flex flex-col gap-4"
        >
          {step === 'association' && (
            <>
              <p className="text-base">{t('settings.wizard.intro')}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <TextField label={t('settings.association.name')} value={draft.name} onChange={(v) => set('name', v)} />
                <TextField
                  label={t('settings.wizard.legalType')}
                  value={draft.legalType}
                  placeholder={t('settings.wizard.legalTypePlaceholder')}
                  onChange={(v) => set('legalType', v)}
                />
                <TextField
                  label={t('settings.association.fiscalCode')}
                  value={draft.fiscalCode}
                  onChange={(v) => set('fiscalCode', v)}
                />
                <TextField
                  label={t('settings.association.president')}
                  value={draft.president}
                  onChange={(v) => set('president', v)}
                />
                <TextField
                  label={t('settings.association.address')}
                  value={draft.address}
                  onChange={(v) => set('address', v)}
                />
                <TextField
                  type="email"
                  label={t('settings.association.email')}
                  value={draft.email}
                  onChange={(v) => set('email', v)}
                />
                <TextField
                  type="tel"
                  label={t('settings.association.phone')}
                  value={draft.phone}
                  onChange={(v) => set('phone', v)}
                />
                <TextField label={t('settings.association.iban')} value={draft.iban} onChange={(v) => set('iban', v)} />
                <TextField
                  type="number"
                  label={t('settings.wizard.activeYear')}
                  value={draft.activeYear}
                  onChange={(v) => set('activeYear', Number(v) || currentYear())}
                />
              </div>
              <CheckRow
                label={t('settings.association.adults')}
                hint={t('settings.association.adultsHint')}
                checked={Boolean(draft.hasAdultMembers)}
                onChange={(on) => setDraft((d) => setAdultMembers(d, on))}
              />
              <CheckRow
                label={t('settings.association.attribution')}
                hint={t('settings.association.attributionHint')}
                checked={Boolean(draft.showApuacampAttributionInDocs)}
                onChange={(on) => set('showApuacampAttributionInDocs', on)}
              />
            </>
          )}

          {step === 'affiliation' && (
            <>
              <TextField
                label={t('settings.association.affiliation')}
                hint={t('settings.association.affiliationHint')}
                value={draft.affiliation}
                onChange={(v) => set('affiliation', v)}
              />
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium">{t('settings.wizard.affiliationSuggestions')}</p>
                <div className="flex flex-wrap gap-2">
                  {AFFILIATION_SUGGESTIONS.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      aria-pressed={draft.affiliation === sug}
                      onClick={() => set('affiliation', sug)}
                      className={`${CHIP_CLASS} ${draft.affiliation === sug ? 'bg-primary text-on-primary' : 'bg-surface'}`}
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-base font-semibold">{t('settings.wizard.presetTitle')}</legend>
                {(
                  [
                    ['asd_generica', 'presetGeneric', 'presetGenericHint'],
                    ['us_acli', 'presetFull', 'presetFullHint'],
                  ] as const
                ).map(([id, label, hint]) => (
                  <label key={id} className="flex items-start gap-3 rounded-card border border-border p-3">
                    <input
                      type="radio"
                      name="wizard-deadline-preset"
                      className="mt-1 size-4 shrink-0 accent-primary"
                      checked={preset === id}
                      onChange={() => setDraft((d) => selectDeadlinePreset(d, id))}
                    />
                    <span className="flex flex-col gap-1">
                      <span className="text-sm font-medium">{t(`settings.wizard.${label}`)}</span>
                      <span className="text-sm text-muted-foreground">{t(`settings.wizard.${hint}`)}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          )}

          {step === 'cards' && (
            <>
              <ListSection<CardTypeConfig>
                title={t('settings.wizard.cardTypesTitle')}
                hint={t('settings.wizard.cardTypesHint')}
                items={cardTypes}
                addLabel={t('settings.wizard.addCardType')}
                onAdd={() =>
                  setList('cardTypes', (l) => [
                    ...l,
                    { id: `Tessera_${l.length + 1}`, label: t('settings.wizard.newCardType'), defaultPrice: 15 },
                  ])
                }
                onRemove={(i) => setList('cardTypes', (l) => without(l, i))}
                nameOf={(c) => c.label || c.id}
                renderRow={(c, i) => (
                  <>
                    <TextField
                      label={t('settings.wizard.cardId')}
                      value={c.id}
                      onChange={(v) => setList('cardTypes', (l) => patchAt(l, i, { id: v }))}
                    />
                    <TextField
                      label={t('settings.wizard.cardLabel')}
                      value={c.label}
                      onChange={(v) => setList('cardTypes', (l) => patchAt(l, i, { label: v }))}
                    />
                    <TextField
                      type="number"
                      label={t('settings.wizard.cardPrice')}
                      value={c.defaultPrice}
                      onChange={(v) => setList('cardTypes', (l) => patchAt(l, i, { defaultPrice: Number(v) || 0 }))}
                    />
                  </>
                )}
              />
              <ListSection<AgeGroupConfig>
                title={t('settings.wizard.ageGroupsTitle')}
                hint={t('settings.wizard.ageGroupsHint')}
                items={ageGroups}
                addLabel={t('settings.wizard.addAgeGroup')}
                onAdd={() =>
                  setList('ageGroups', (l) => [
                    ...l,
                    { id: `Gruppo_${l.length + 1}`, label: t('settings.wizard.newAgeGroup') },
                  ])
                }
                onRemove={(i) => setList('ageGroups', (l) => without(l, i))}
                nameOf={(g) => g.label || g.id}
                renderRow={(g, i) => (
                  <>
                    <TextField
                      label={t('settings.wizard.groupId')}
                      value={g.id}
                      onChange={(v) => setList('ageGroups', (l) => patchAt(l, i, { id: v }))}
                    />
                    <TextField
                      label={t('settings.wizard.groupLabel')}
                      value={g.label}
                      onChange={(v) => setList('ageGroups', (l) => patchAt(l, i, { label: v }))}
                    />
                  </>
                )}
              />
            </>
          )}

          {step === 'categories' && (
            <>
              <ListSection<CashCategoryConfig>
                title={t('settings.wizard.cashTitle')}
                hint={t('settings.wizard.cashHint')}
                items={cashCategories}
                addLabel={t('settings.wizard.addCash')}
                onAdd={() =>
                  setList('cashCategories', (l) => [
                    ...l,
                    { id: `Cat_${l.length + 1}`, label: t('settings.wizard.newCash'), kind: 'entrambe' },
                  ])
                }
                onRemove={(i) => setList('cashCategories', (l) => without(l, i))}
                nameOf={(c) => c.label || c.id}
                renderRow={(c, i) => (
                  <>
                    <TextField
                      label={t('settings.wizard.cashId')}
                      value={c.id}
                      onChange={(v) => setList('cashCategories', (l) => patchAt(l, i, { id: v }))}
                    />
                    <TextField
                      label={t('settings.wizard.cashLabel')}
                      value={c.label}
                      onChange={(v) => setList('cashCategories', (l) => patchAt(l, i, { label: v }))}
                    />
                    <Field label={t('settings.wizard.cashKind')}>
                      {(control) => (
                        <select
                          {...control}
                          value={c.kind}
                          onChange={(e) =>
                            setList('cashCategories', (l) =>
                              patchAt(l, i, { kind: e.target.value as CashCategoryConfig['kind'] }),
                            )
                          }
                          className={CONTROL_CLASS}
                        >
                          {(['entrambe', 'entrata', 'uscita'] as const).map((k) => (
                            <option key={k} value={k}>
                              {t(`settings.wizard.kinds.${k}`)}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                  </>
                )}
              />
              <ListSection<EventCategoryConfig>
                title={t('settings.wizard.eventsTitle')}
                hint={t('settings.wizard.eventsHint')}
                items={eventCategories}
                addLabel={t('settings.wizard.addEvent')}
                onAdd={() =>
                  setList('eventCategories', (l) => [
                    ...l,
                    {
                      id: `ev_cat_${l.length + 1}`,
                      label: t('settings.wizard.newEvent'),
                      cashCategoryId: cashCategories[0]?.id ?? 'Evento',
                    },
                  ])
                }
                onRemove={(i) => setList('eventCategories', (l) => without(l, i))}
                nameOf={(c) => c.label || c.id}
                renderRow={(c, i) => (
                  <>
                    <TextField
                      label={t('settings.wizard.eventId')}
                      value={c.id}
                      onChange={(v) => setList('eventCategories', (l) => patchAt(l, i, { id: v }))}
                    />
                    <TextField
                      label={t('settings.wizard.eventLabel')}
                      value={c.label}
                      onChange={(v) => setList('eventCategories', (l) => patchAt(l, i, { label: v }))}
                    />
                    <Field label={t('settings.wizard.eventCash')}>
                      {(control) => (
                        <select
                          {...control}
                          value={c.cashCategoryId}
                          onChange={(e) =>
                            setList('eventCategories', (l) => patchAt(l, i, { cashCategoryId: e.target.value }))
                          }
                          className={CONTROL_CLASS}
                        >
                          {!cashCategories.some((cc) => cc.id === c.cashCategoryId) && (
                            <option value={c.cashCategoryId}>{c.cashCategoryId}</option>
                          )}
                          {cashCategories.map((cc) => (
                            <option key={cc.id} value={cc.id}>
                              {cc.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                  </>
                )}
              />
            </>
          )}
        </div>
      </div>
    </SidePanel>
  );
}

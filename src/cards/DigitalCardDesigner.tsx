// Pacchetto D-7 — modello della tessera digitale (inventario §6 TDG-02…TDG-04).
// Ogni modifica si salva subito sul profilo più recente e tocca solo il modello della tessera, lo stemma
// o i nomi delle assicurazioni. Disposizioni pronte, stemma, sfondo e ripristino dei nomi hanno «Annulla».
import { useRef, useState, type ChangeEvent, type JSX, type KeyboardEvent } from 'react';
import { RotateCcw, Trash2, Upload, Wand2 } from 'lucide-react';
import type {
  AssociationProfile,
  DigitalCardFieldId,
  DigitalCardFieldPlacement,
  DigitalCardThemePreset,
  InsuranceType,
} from '../types';
import {
  DEFAULT_INSURANCE_TYPE_LABELS,
  DIGITAL_CARD_LAYOUT_PRESETS,
  generateAsdEmblemDataUrl,
  processDigitalCardBackgroundFile,
  resolveDigitalCardConfig,
  resolveInsuranceTypeLabels,
} from '../utils/digitalCard';
import { compressImageFileToDataUrl } from '../utils/formAndReceiptTemplates';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useToast } from '../ui/Toast';
import { t, type MessageKey } from '../i18n';
import {
  applyLogoSnapshot,
  logoSnapshot,
  patchCardConfig,
  pickCardConfig,
  resetInsuranceLabels,
  setInsuranceLabel,
  updateCardField,
} from './digitalCardDesign';

export type ProfileChange = (
  update: (p: AssociationProfile) => AssociationProfile,
  opts?: { recordUndo?: boolean },
) => void;

export interface DigitalCardDesignerProps {
  profile: AssociationProfile;
  onChange: ProfileChange;
  fieldId: DigitalCardFieldId;
  onPickField(id: DigitalCardFieldId): void;
}

type DesignTab = 'positions' | 'bg-logo' | 'insurance-names';
const TABS: DesignTab[] = ['positions', 'bg-logo', 'insurance-names'];
const TAB_LABEL: Record<DesignTab, MessageKey> = {
  positions: 'cards.digital.design.positions',
  'bg-logo': 'cards.digital.design.logoBackground',
  'insurance-names': 'cards.digital.design.insuranceNames',
};
const THEMES: DigitalCardThemePreset[] = ['apuacamp_emerald', 'usacli_sport_blue', 'gold_prestige', 'minimal_light'];

const GROUP_CLASS = 'flex flex-col gap-4 rounded-card border border-border p-4';
const SEGMENT_CLASS = 'inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium';
const CHIP_CLASS = 'inline-flex min-h-11 items-center rounded-control border px-3 text-sm font-medium';
const CHECK_CLASS = 'flex min-h-11 items-center gap-3 text-sm font-medium';
const RANGE_CLASS = 'min-h-11 w-full accent-primary';

function Slider(props: {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  unit: 'percent' | 'pixels';
  onChange(v: number): void;
}): JSX.Element {
  const shown = t(props.unit === 'percent' ? 'cards.digital.design.percent' : 'cards.digital.design.pixels', {
    value: props.value,
  });
  return (
    <Field id={props.id} label={props.label}>
      {(control) => (
        <div className="flex items-center gap-3">
          <input
            {...control}
            type="range"
            min={props.min}
            max={props.max}
            value={props.value}
            aria-valuetext={shown}
            onChange={(e) => props.onChange(Number(e.target.value))}
            className={RANGE_CLASS}
          />
          <span className="w-12 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{shown}</span>
        </div>
      )}
    </Field>
  );
}

export function DigitalCardDesigner({
  profile,
  onChange,
  fieldId,
  onPickField,
}: DigitalCardDesignerProps): JSX.Element {
  const toast = useToast();
  const [tab, setTab] = useState<DesignTab>('positions');
  const tabRefs = useRef<Partial<Record<DesignTab, HTMLButtonElement | null>>>({});
  const logoFile = useRef<HTMLInputElement>(null);
  const bgFile = useRef<HTMLInputElement>(null);
  const cfg = resolveDigitalCardConfig(profile);
  const labels = resolveInsuranceTypeLabels(profile);
  const field: DigitalCardFieldPlacement = cfg.fields.find((f) => f.id === fieldId) || cfg.fields[0];

  /** Modifica continua (cursori, testo, colore): niente «Annulla» per ogni passo. */
  const live = (update: (p: AssociationProfile) => AssociationProfile) => onChange(update, { recordUndo: false });
  const setField = (patch: Partial<DigitalCardFieldPlacement>, continuous = false) => {
    const update = (p: AssociationProfile) => updateCardField(p, field.id, patch);
    if (continuous) live(update);
    else onChange(update);
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.indexOf(tab);
    let next: DesignTab | null = null;
    if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
    else if (e.key === 'ArrowLeft') next = TABS[(i - 1 + TABS.length) % TABS.length];
    else if (e.key === 'Home') next = TABS[0];
    else if (e.key === 'End') next = TABS[TABS.length - 1];
    if (!next) return;
    e.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const applyPreset = (presetId: string) => {
    const preset = DIGITAL_CARD_LAYOUT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const before = pickCardConfig(profile, ['fields']);
    onChange((p) => patchCardConfig(p, { fields: preset.applyToFields(resolveDigitalCardConfig(p).fields) }));
    toast.show({
      message: t('cards.digital.design.presetApplied', { name: preset.name }),
      tone: 'success',
      undo: () => onChange((p) => patchCardConfig(p, before)),
    });
  };

  const setLogo = (url: string, message: string) => {
    const before = logoSnapshot(profile);
    onChange((p) => ({ ...patchCardConfig(p, { showLogo: true }), logoImageDataUrl: url }));
    toast.show({ message, tone: 'success', undo: () => onChange((p) => applyLogoSnapshot(p, before)) });
  };

  const pickLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    compressImageFileToDataUrl(file, 360, 360)
      .then((url) => setLogo(url, t('cards.digital.logo.uploaded')))
      .catch(() => toast.show({ message: t('cards.digital.logo.error'), tone: 'danger' }));
  };

  const generateLogo = () =>
    setLogo(
      generateAsdEmblemDataUrl(profile.name, profile.affiliation),
      t('cards.digital.logo.generated', { name: profile.name }),
    );

  const BG_KEYS = ['backgroundDataUrl', 'backgroundRawPdfDataUrl', 'backgroundFileName'] as const;
  const pickBackground = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processDigitalCardBackgroundFile(file)
      .then((processed) => {
        const before = pickCardConfig(profile, [...BG_KEYS]);
        onChange((p) =>
          patchCardConfig(p, {
            backgroundDataUrl: processed.previewDataUrl,
            backgroundRawPdfDataUrl: undefined,
            backgroundFileName: processed.fileName,
          }),
        );
        toast.show({
          message: t('cards.digital.background.uploaded', { name: processed.fileName }),
          tone: 'success',
          undo: () => onChange((p) => patchCardConfig(p, before)),
        });
      })
      .catch(() => toast.show({ message: t('cards.digital.background.error'), tone: 'danger' }));
  };

  const removeBackground = () => {
    const before = pickCardConfig(profile, [...BG_KEYS]);
    onChange((p) =>
      patchCardConfig(p, {
        backgroundDataUrl: undefined,
        backgroundRawPdfDataUrl: undefined,
        backgroundFileName: undefined,
      }),
    );
    toast.show({
      message: t('cards.digital.background.removed'),
      tone: 'success',
      undo: () => onChange((p) => patchCardConfig(p, before)),
    });
  };

  const resetNames = () => {
    const before = profile.insuranceTypeLabels;
    onChange(resetInsuranceLabels);
    toast.show({
      message: t('cards.digital.insuranceNames.resetDone'),
      tone: 'success',
      undo: () => onChange((p) => ({ ...p, insuranceTypeLabels: before })),
    });
  };

  return (
    <section className="flex flex-col gap-4" aria-label={t('cards.digital.modes.design')}>
      <p className="text-sm text-muted-foreground">{t('cards.digital.design.autosave')}</p>
      <div
        role="tablist"
        aria-label={t('cards.digital.design.tabs')}
        className="flex flex-wrap gap-1 border-b border-border pb-2"
      >
        {TABS.map((key) => (
          <button
            key={key}
            ref={(el) => {
              tabRefs.current[key] = el;
            }}
            id={`tab-card-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls="panel-card-design"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={onTabKey}
            className={`${SEGMENT_CLASS} ${tab === key ? 'bg-primary text-on-primary' : 'text-foreground'}`}
          >
            {t(TAB_LABEL[key])}
          </button>
        ))}
      </div>

      <div id="panel-card-design" role="tabpanel" aria-labelledby={`tab-card-${tab}`} className="flex flex-col gap-4">
        {tab === 'positions' && (
          <>
            <div className={GROUP_CLASS}>
              <h3 className="text-sm font-semibold text-foreground">{t('cards.digital.design.presets')}</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {DIGITAL_CARD_LAYOUT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    id={`btn-card-preset-${preset.id}`}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className="flex min-h-11 flex-col items-start gap-1 rounded-control border border-border bg-surface p-3 text-left hover:bg-surface-muted"
                  >
                    <span className="text-sm font-medium text-foreground">{preset.name}</span>
                    <span className="text-sm text-muted-foreground">{preset.description}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={GROUP_CLASS}>
              <h3 className="text-sm font-semibold text-foreground">{t('cards.digital.design.field')}</h3>
              <div className="flex flex-wrap gap-2">
                {cfg.fields.map((f) => (
                  <button
                    key={f.id}
                    id={`btn-select-card-field-${f.id}`}
                    type="button"
                    aria-pressed={f.id === field.id}
                    onClick={() => onPickField(f.id)}
                    className={`${CHIP_CLASS} ${
                      f.id === field.id
                        ? 'border-primary bg-primary text-on-primary'
                        : f.visible
                          ? 'border-border bg-surface text-foreground'
                          : 'border-border bg-surface-muted text-muted-foreground line-through'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <label className={CHECK_CLASS}>
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={field.visible}
                  onChange={(e) => setField({ visible: e.target.checked })}
                />
                {t('cards.digital.design.visible')}
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Slider
                  id="slider-card-field-x"
                  label={t('cards.digital.design.x')}
                  value={field.xPercent}
                  min={2}
                  max={96}
                  unit="percent"
                  onChange={(v) => setField({ xPercent: v }, true)}
                />
                <Slider
                  id="slider-card-field-y"
                  label={t('cards.digital.design.y')}
                  value={field.yPercent}
                  min={4}
                  max={94}
                  unit="percent"
                  onChange={(v) => setField({ yPercent: v }, true)}
                />
                <Slider
                  label={t('cards.digital.design.size')}
                  value={field.fontSize}
                  min={8}
                  max={28}
                  unit="pixels"
                  onChange={(v) => setField({ fontSize: v }, true)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('cards.digital.design.color')}>
                    {(control) => (
                      <input
                        {...control}
                        type="color"
                        value={field.color}
                        onChange={(e) => setField({ color: e.target.value }, true)}
                        className="min-h-11 w-full rounded-control border border-border-strong bg-surface"
                      />
                    )}
                  </Field>
                  <Field label={t('cards.digital.design.align')}>
                    {(control) => (
                      <select
                        {...control}
                        value={field.align}
                        onChange={(e) => setField({ align: e.target.value as DigitalCardFieldPlacement['align'] })}
                        className={CONTROL_CLASS}
                      >
                        <option value="left">{t('cards.digital.design.alignLeft')}</option>
                        <option value="center">{t('cards.digital.design.alignCenter')}</option>
                        <option value="right">{t('cards.digital.design.alignRight')}</option>
                      </select>
                    )}
                  </Field>
                </div>
              </div>

              <label className={CHECK_CLASS}>
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={field.showLabelPrefix}
                  onChange={(e) => setField({ showLabelPrefix: e.target.checked })}
                />
                {t('cards.digital.design.showPrefix')}
              </label>
              <Field label={t('cards.digital.design.prefix')}>
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    placeholder={t('cards.digital.design.prefixPlaceholder')}
                    value={field.customPrefix || ''}
                    onChange={(e) => setField({ customPrefix: e.target.value }, true)}
                    className={CONTROL_CLASS}
                  />
                )}
              </Field>
            </div>
          </>
        )}

        {tab === 'bg-logo' && (
          <>
            <div className={GROUP_CLASS}>
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-semibold text-foreground">{t('cards.digital.logo.title')}</h3>
                <p className="text-sm text-muted-foreground">{t('cards.digital.logo.hint')}</p>
              </div>
              <label className={CHECK_CLASS}>
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={cfg.showLogo}
                  onChange={(e) => onChange((p) => patchCardConfig(p, { showLogo: e.target.checked }))}
                />
                {t('cards.digital.logo.show')}
              </label>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={Upload} onClick={() => logoFile.current?.click()}>
                  {t('cards.digital.logo.upload')}
                </Button>
                <input
                  id="input-card-logo-upload"
                  ref={logoFile}
                  type="file"
                  accept="image/*"
                  hidden
                  aria-hidden="true"
                  tabIndex={-1}
                  onChange={pickLogo}
                />
                <Button id="btn-card-generate-emblem" variant="secondary" icon={Wand2} onClick={generateLogo}>
                  {t('cards.digital.logo.generate')}
                </Button>
              </div>
              {cfg.showLogo && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Slider
                    label={t('cards.digital.design.x')}
                    value={cfg.logoXPercent}
                    min={5}
                    max={95}
                    unit="percent"
                    onChange={(v) => live((p) => patchCardConfig(p, { logoXPercent: v }))}
                  />
                  <Slider
                    label={t('cards.digital.design.y')}
                    value={cfg.logoYPercent}
                    min={8}
                    max={92}
                    unit="percent"
                    onChange={(v) => live((p) => patchCardConfig(p, { logoYPercent: v }))}
                  />
                  <Slider
                    label={t('cards.digital.logo.scale')}
                    value={cfg.logoScalePercent}
                    min={50}
                    max={170}
                    unit="percent"
                    onChange={(v) => live((p) => patchCardConfig(p, { logoScalePercent: v }))}
                  />
                </div>
              )}
            </div>

            <div className={GROUP_CLASS}>
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-semibold text-foreground">{t('cards.digital.background.title')}</h3>
                <p className="text-sm text-muted-foreground">{t('cards.digital.background.hint')}</p>
              </div>
              {cfg.backgroundDataUrl && (
                <p className="text-sm text-foreground">
                  {cfg.backgroundFileName
                    ? t('cards.digital.background.current', { name: cfg.backgroundFileName })
                    : t('cards.digital.background.currentUnnamed')}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={Upload} onClick={() => bgFile.current?.click()}>
                  {t('cards.digital.background.upload')}
                </Button>
                <input
                  id="input-card-bg-upload"
                  ref={bgFile}
                  type="file"
                  accept=".pdf,application/pdf,image/*"
                  hidden
                  aria-hidden="true"
                  tabIndex={-1}
                  onChange={pickBackground}
                />
                {cfg.backgroundDataUrl && (
                  <Button id="btn-card-remove-bg" variant="ghost" icon={Trash2} onClick={removeBackground}>
                    {t('cards.digital.background.remove')}
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <h4 className="text-sm font-medium text-foreground">{t('cards.digital.theme.title')}</h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {THEMES.map((id) => (
                    <button
                      key={id}
                      id={`btn-card-theme-${id}`}
                      type="button"
                      aria-pressed={cfg.themePreset === id}
                      onClick={() => onChange((p) => patchCardConfig(p, { themePreset: id }))}
                      className={`${CHIP_CLASS} justify-center ${
                        cfg.themePreset === id
                          ? 'border-primary bg-primary-soft text-foreground'
                          : 'border-border bg-surface text-foreground'
                      }`}
                    >
                      {t(`cards.digital.theme.${id}` as MessageKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'insurance-names' && (
          <div className={GROUP_CLASS}>
            <p className="text-sm text-muted-foreground">{t('cards.digital.insuranceNames.hint')}</p>
            {(Object.keys(labels) as InsuranceType[]).map((tier) => (
              <Field
                key={tier}
                id={`input-insurance-label-${tier}`}
                label={t('cards.digital.insuranceNames.tier', { tier })}
                hint={
                  DEFAULT_INSURANCE_TYPE_LABELS[tier]
                    ? t('cards.digital.insuranceNames.defaultLabel', { label: DEFAULT_INSURANCE_TYPE_LABELS[tier] })
                    : undefined
                }
              >
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    value={labels[tier] ?? ''}
                    onChange={(e) => live((p) => setInsuranceLabel(p, tier, e.target.value))}
                    className={CONTROL_CLASS}
                  />
                )}
              </Field>
            ))}
            <div>
              <Button id="btn-card-reset-insurance-names" variant="ghost" icon={RotateCcw} onClick={resetNames}>
                {t('cards.digital.insuranceNames.reset')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

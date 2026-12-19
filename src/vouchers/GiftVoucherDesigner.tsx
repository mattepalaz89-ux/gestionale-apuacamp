// Pacchetto E-2: modello dell'immagine del buono regalo (uno per associazione, come la tessera).
// Si lavora su una bozza con anteprima dal vivo; «Salva il modello» la scrive sul profilo più recente
// (solo il campo giftVoucherTemplate) con «Annulla» che rimette il modello di prima.
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type JSX } from 'react';
import { RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import type {
  AssociationProfile,
  GiftVoucher,
  GiftVoucherFieldId,
  GiftVoucherFieldPlacement,
  GiftVoucherTemplateConfig,
} from '../types';
import { processDigitalCardBackgroundFile } from '../utils/digitalCard';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useToast } from '../ui/Toast';
import { t } from '../i18n';
import { renderVoucherToCanvas } from './voucherImage';
import {
  DEFAULT_VOUCHER_TEMPLATE,
  VOUCHER_FIELD_IDS,
  resolveVoucherTemplate,
  sampleVoucher,
  updateVoucherField,
} from './voucherTemplate';

const GROUP_CLASS = 'flex flex-col gap-4 rounded-card border border-border p-4';
const CHECK_CLASS = 'flex min-h-11 items-center gap-3 text-sm font-medium';
const RANGE_CLASS = 'min-h-11 w-full accent-primary';
const COLOR_CLASS = 'min-h-11 w-full rounded-control border border-border-strong bg-surface';

function Slider(props: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange(v: number): void;
}): JSX.Element {
  return (
    <Field id={props.id} label={props.label}>
      {(control) => (
        <input
          {...control}
          type="range"
          min={props.min}
          max={props.max}
          step={props.step ?? 1}
          value={props.value}
          onChange={(e) => props.onChange(Number(e.target.value))}
          className={RANGE_CLASS}
        />
      )}
    </Field>
  );
}

export interface GiftVoucherDesignerProps {
  profile: AssociationProfile;
  /** Buono da mostrare nell'anteprima (il più recente o quello aperto); senza, un esempio. */
  sample: GiftVoucher | null;
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  onClose(): void;
}

export function GiftVoucherDesigner({
  profile,
  sample,
  onChangeProfile,
  onClose,
}: GiftVoucherDesignerProps): JSX.Element {
  const toast = useToast();
  const [draft, setDraft] = useState<GiftVoucherTemplateConfig>(() => resolveVoucherTemplate(profile));
  const [fieldId, setFieldId] = useState<GiftVoucherFieldId>('beneficiary');
  const [preview, setPreview] = useState('');
  const bgFile = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => sample ?? sampleVoucher(profile), [sample, profile]);

  useEffect(() => {
    let alive = true;
    renderVoucherToCanvas(shown, profile, draft)
      .then((canvas) => {
        if (alive) setPreview(canvas.toDataURL('image/png'));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [shown, profile, draft]);

  const patch = (p: Partial<GiftVoucherTemplateConfig>) => setDraft((d) => ({ ...d, ...p }));
  const field = draft.fields.find((f) => f.id === fieldId) ?? draft.fields[0];
  const setField = (p: Partial<Omit<GiftVoucherFieldPlacement, 'id'>>) =>
    setDraft((d) => updateVoucherField(d, fieldId, p));

  const pickBackground = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processDigitalCardBackgroundFile(file)
      .then((processed) =>
        patch({
          backgroundDataUrl: processed.previewDataUrl,
          backgroundRawPdfDataUrl: undefined,
          backgroundFileName: processed.fileName,
        }),
      )
      .catch(() => toast.show({ message: t('vouchers.designer.backgroundError'), tone: 'danger' }));
  };

  const save = () => {
    const before = profile.giftVoucherTemplate;
    const next = draft;
    onChangeProfile(t('vouchers.designer.save'), (p) => ({ ...p, giftVoucherTemplate: next }));
    toast.show({
      message: t('vouchers.designer.saved'),
      tone: 'success',
      undo: () => onChangeProfile(t('vouchers.designer.save'), (p) => ({ ...p, giftVoucherTemplate: before })),
    });
    onClose();
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{t('vouchers.designer.intro')}</p>

      <figure className="flex flex-col gap-2">
        <figcaption className="text-sm font-medium text-foreground">{t('vouchers.designer.preview')}</figcaption>
        {preview ? (
          <img
            id="voucher-designer-preview"
            src={preview}
            alt={t('vouchers.designer.previewAlt', { code: shown.code })}
            className="w-full rounded-card border border-border"
          />
        ) : (
          <div className="aspect-video w-full rounded-card border border-border bg-muted" aria-hidden="true" />
        )}
      </figure>

      <section className={GROUP_CLASS} aria-label={t('vouchers.designer.background')}>
        <h3 className="text-sm font-semibold text-foreground">{t('vouchers.designer.background')}</h3>
        {draft.backgroundFileName && (
          <p className="text-sm text-muted-foreground">
            {t('vouchers.designer.backgroundName', { name: draft.backgroundFileName })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button id="btn-voucher-bg-upload" variant="secondary" icon={Upload} onClick={() => bgFile.current?.click()}>
            {t('vouchers.designer.upload')}
          </Button>
          <input
            ref={bgFile}
            id="input-voucher-bg"
            type="file"
            accept=".pdf,application/pdf,image/*"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={pickBackground}
          />
          {draft.backgroundDataUrl && (
            <Button
              id="btn-voucher-bg-remove"
              variant="secondary"
              icon={Trash2}
              onClick={() =>
                patch({
                  backgroundDataUrl: undefined,
                  backgroundRawPdfDataUrl: undefined,
                  backgroundFileName: undefined,
                })
              }
            >
              {t('vouchers.designer.removeBackground')}
            </Button>
          )}
        </div>
        <Slider
          id="input-voucher-bg-opacity"
          label={t('vouchers.designer.opacity', { value: Math.round(draft.backgroundOpacity * 100) })}
          value={Math.round(draft.backgroundOpacity * 100)}
          min={0}
          max={100}
          step={5}
          onChange={(v) => patch({ backgroundOpacity: v / 100 })}
        />
        <Field id="input-voucher-base-color" label={t('vouchers.designer.baseColor')}>
          {(control) => (
            <input
              {...control}
              type="color"
              value={draft.baseColor}
              onChange={(e) => patch({ baseColor: e.target.value })}
              className={COLOR_CLASS}
            />
          )}
        </Field>
      </section>

      <section className={GROUP_CLASS}>
        <label className={CHECK_CLASS}>
          <input
            id="input-voucher-show-logo"
            type="checkbox"
            className="size-5 accent-primary"
            checked={draft.showLogo}
            onChange={(e) => patch({ showLogo: e.target.checked })}
          />
          {t('vouchers.designer.logo')}
        </label>
        {draft.showLogo && (
          <>
            <Slider
              id="input-voucher-logo-x"
              label={t('vouchers.designer.logoX', { value: draft.logoXPercent })}
              value={draft.logoXPercent}
              min={0}
              max={100}
              onChange={(v) => patch({ logoXPercent: v })}
            />
            <Slider
              id="input-voucher-logo-y"
              label={t('vouchers.designer.logoY', { value: draft.logoYPercent })}
              value={draft.logoYPercent}
              min={0}
              max={100}
              onChange={(v) => patch({ logoYPercent: v })}
            />
            <Slider
              id="input-voucher-logo-scale"
              label={t('vouchers.designer.logoScale', { value: draft.logoScalePercent })}
              value={draft.logoScalePercent}
              min={40}
              max={200}
              step={5}
              onChange={(v) => patch({ logoScalePercent: v })}
            />
          </>
        )}
      </section>

      <section className={GROUP_CLASS}>
        <Field id="input-voucher-title-text" label={t('vouchers.designer.titleText')}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.titleText}
              maxLength={60}
              onChange={(e) => patch({ titleText: e.target.value })}
              className={CONTROL_CLASS}
            />
          )}
        </Field>
        <Field id="input-voucher-message-text" label={t('vouchers.designer.messageText')}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.messageText}
              maxLength={120}
              onChange={(e) => patch({ messageText: e.target.value })}
              className={CONTROL_CLASS}
            />
          )}
        </Field>
      </section>

      <section className={GROUP_CLASS}>
        <Field id="input-voucher-field" label={t('vouchers.designer.field')}>
          {(control) => (
            <select
              {...control}
              value={fieldId}
              onChange={(e) => setFieldId(e.target.value as GiftVoucherFieldId)}
              className={CONTROL_CLASS}
            >
              {VOUCHER_FIELD_IDS.map((id) => (
                <option key={id} value={id}>
                  {t(`vouchers.designer.fields.${id}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <label className={CHECK_CLASS}>
          <input
            id="input-voucher-field-visible"
            type="checkbox"
            className="size-5 accent-primary"
            checked={field.visible}
            onChange={(e) => setField({ visible: e.target.checked })}
          />
          {t('vouchers.designer.fieldVisible')}
        </label>
        {field.visible && (
          <>
            <Slider
              id="input-voucher-field-x"
              label={t('vouchers.designer.fieldX', { value: field.xPercent })}
              value={field.xPercent}
              min={0}
              max={100}
              onChange={(v) => setField({ xPercent: v })}
            />
            <Slider
              id="input-voucher-field-y"
              label={t('vouchers.designer.fieldY', { value: field.yPercent })}
              value={field.yPercent}
              min={0}
              max={100}
              onChange={(v) => setField({ yPercent: v })}
            />
            <Slider
              id="input-voucher-field-size"
              label={t('vouchers.designer.fieldSize', { value: field.fontSize })}
              value={field.fontSize}
              min={8}
              max={48}
              onChange={(v) => setField({ fontSize: v })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field id="input-voucher-field-color" label={t('vouchers.designer.fieldColor')}>
                {(control) => (
                  <input
                    {...control}
                    type="color"
                    value={field.color}
                    onChange={(e) => setField({ color: e.target.value })}
                    className={COLOR_CLASS}
                  />
                )}
              </Field>
              <Field id="input-voucher-field-align" label={t('vouchers.designer.fieldAlign')}>
                {(control) => (
                  <select
                    {...control}
                    value={field.align}
                    onChange={(e) => setField({ align: e.target.value as GiftVoucherFieldPlacement['align'] })}
                    className={CONTROL_CLASS}
                  >
                    <option value="left">{t('vouchers.designer.align.left')}</option>
                    <option value="center">{t('vouchers.designer.align.center')}</option>
                    <option value="right">{t('vouchers.designer.align.right')}</option>
                  </select>
                )}
              </Field>
            </div>
          </>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <Button id="btn-voucher-designer-save" icon={Save} onClick={save}>
          {t('vouchers.designer.save')}
        </Button>
        <Button
          id="btn-voucher-designer-reset"
          variant="secondary"
          icon={RotateCcw}
          onClick={() => setDraft(DEFAULT_VOUCHER_TEMPLATE)}
        >
          {t('vouchers.designer.reset')}
        </Button>
      </div>
    </div>
  );
}

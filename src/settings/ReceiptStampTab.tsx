// Ricevute ed email › Timbro e firma (pacchetto D-6, RCF-08…RCF-10, IMP-18). Le immagini (carica, genera,
// disegna, rimuovi) si salvano subito, con «Annulla» (lo gestisce la pagina); posizione, dimensione e
// «Metti sul PDF» restano nel modulo fino a «Salva le modifiche».
import { useRef, useState, type ChangeEvent, type JSX } from 'react';
import { PenTool, Trash2, Upload, Wand2 } from 'lucide-react';
import type { ImageOverlayConfig, ReceiptTemplateConfig } from '../types';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t, type MessageKey } from '../i18n';
import { SignaturePadPanel } from './SignaturePadPanel';

export type ImageKind = 'stamp' | 'signature';

const CARD_CLASS = 'flex flex-col gap-4 rounded-card border border-border p-4';
const THUMB_CLASS =
  'flex h-16 min-w-24 items-center justify-center rounded-control border border-border bg-surface-muted px-2 text-sm text-muted-foreground';

interface SliderProps {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  display: string;
  onChange(value: number): void;
}

function Slider({ id, label, min, max, value, display, onChange }: SliderProps): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <output htmlFor={id} className="tabular-nums text-muted-foreground">
          {display}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={display}
        className="min-h-11 w-full accent-primary"
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export interface ReceiptStampTabProps {
  config: ReceiptTemplateConfig;
  onChange(update: (c: ReceiptTemplateConfig) => ReceiptTemplateConfig): void;
  stampDataUrl?: string;
  signatureDataUrl?: string;
  /** Carica il file come immagine (compressa) e la salva subito. */
  onUpload(kind: ImageKind, file: File): void;
  onGenerate(kind: ImageKind): void;
  onDrawn(dataUrl: string): void;
  onRemove(kind: ImageKind): void;
}

export function ReceiptStampTab(props: ReceiptStampTabProps): JSX.Element {
  const { config, onChange } = props;
  const stampFile = useRef<HTMLInputElement | null>(null);
  const signFile = useRef<HTMLInputElement | null>(null);
  const [padOpen, setPadOpen] = useState(false);

  const overlay = (kind: ImageKind): ImageOverlayConfig =>
    (kind === 'stamp' ? config.stampOverlay : config.signatureOverlay) as ImageOverlayConfig;
  const setOverlay = (kind: ImageKind, patch: Partial<ImageOverlayConfig>) =>
    onChange((c) =>
      kind === 'stamp'
        ? { ...c, stampOverlay: { ...(c.stampOverlay as ImageOverlayConfig), ...patch } }
        : { ...c, signatureOverlay: { ...(c.signatureOverlay as ImageOverlayConfig), ...patch } },
    );

  const pick = (kind: ImageKind) => (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) props.onUpload(kind, file);
  };

  const thumb = (url: string | undefined, alt: MessageKey, none: MessageKey, testId: string) => (
    <div className={THUMB_CLASS} data-testid={testId}>
      {url ? <img src={url} alt={t(alt)} className="h-12 w-auto object-contain" /> : t(none)}
    </div>
  );

  const show = (id: string, label: MessageKey, checked: boolean, key: 'showStamp' | 'showSignature') => (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input
        id={id}
        type="checkbox"
        className="size-4 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange((c) => ({ ...c, [key]: e.target.checked }))}
      />
      <span>{t(label)}</span>
    </label>
  );

  const stamp = overlay('stamp');
  const sign = overlay('signature');

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('settings.receipts.stamp.slidersNote')}</p>

      <section className={CARD_CLASS} aria-labelledby="receipt-stamp-title" data-testid="receipt-stamp">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="receipt-stamp-title" className="text-base font-semibold">
              {t('settings.receipts.stamp.stampTitle')}
            </h3>
            <p className="text-sm text-muted-foreground">{t('settings.receipts.stamp.stampHint')}</p>
          </div>
          {thumb(
            props.stampDataUrl,
            'settings.receipts.stamp.stampAlt',
            'settings.receipts.stamp.stampNone',
            'stamp-thumb',
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button id="btn-stamp-upload" variant="secondary" icon={Upload} onClick={() => stampFile.current?.click()}>
            {t('settings.receipts.stamp.upload')}
          </Button>
          <input
            id="input-file-timbro-asd"
            ref={stampFile}
            type="file"
            accept="image/*"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={pick('stamp')}
          />
          <Button id="btn-stamp-generate" variant="secondary" icon={Wand2} onClick={() => props.onGenerate('stamp')}>
            {t('settings.receipts.stamp.generate')}
          </Button>
          {props.stampDataUrl && (
            <Button id="btn-stamp-remove" variant="ghost" icon={Trash2} onClick={() => props.onRemove('stamp')}>
              {t('settings.receipts.stamp.remove')}
            </Button>
          )}
        </div>
        {show('check-receipt-show-stamp', 'settings.receipts.stamp.stampShow', config.showStamp, 'showStamp')}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Slider
            id="range-stamp-size"
            label={t('settings.receipts.stamp.size')}
            min={50}
            max={170}
            value={stamp.scalePercent}
            display={`${stamp.scalePercent}%`}
            onChange={(v) => setOverlay('stamp', { scalePercent: v })}
          />
          <Slider
            id="range-stamp-rotation"
            label={t('settings.receipts.stamp.rotation')}
            min={-25}
            max={25}
            value={stamp.rotationDeg}
            display={`${stamp.rotationDeg}°`}
            onChange={(v) => setOverlay('stamp', { rotationDeg: v })}
          />
          <Slider
            id="range-stamp-opacity"
            label={t('settings.receipts.stamp.opacity')}
            min={30}
            max={100}
            value={Math.round(stamp.opacity * 100)}
            display={`${Math.round(stamp.opacity * 100)}%`}
            onChange={(v) => setOverlay('stamp', { opacity: v / 100 })}
          />
          <Field id="select-stamp-mode" label={t('settings.receipts.stamp.mode')}>
            {(c) => (
              <select
                {...c}
                className={CONTROL_CLASS}
                value={stamp.overlapMode}
                onChange={(e) =>
                  setOverlay('stamp', { overlapMode: e.target.value as ImageOverlayConfig['overlapMode'] })
                }
              >
                <option value="overlap_signature">{t('settings.receipts.stamp.modeOverlap')}</option>
                <option value="dedicated_box">{t('settings.receipts.stamp.modeBox')}</option>
              </select>
            )}
          </Field>
          <Slider
            id="range-stamp-x"
            label={t('settings.receipts.stamp.offsetX')}
            min={-120}
            max={120}
            value={stamp.offsetX}
            display={`${stamp.offsetX} px`}
            onChange={(v) => setOverlay('stamp', { offsetX: v })}
          />
          <Slider
            id="range-stamp-y"
            label={t('settings.receipts.stamp.offsetY')}
            min={-70}
            max={70}
            value={stamp.offsetY}
            display={`${stamp.offsetY} px`}
            onChange={(v) => setOverlay('stamp', { offsetY: v })}
          />
        </div>
      </section>

      <section className={CARD_CLASS} aria-labelledby="receipt-signature-title" data-testid="receipt-signature">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="receipt-signature-title" className="text-base font-semibold">
              {t('settings.receipts.stamp.signTitle')}
            </h3>
            <p className="text-sm text-muted-foreground">{t('settings.receipts.stamp.signHint')}</p>
          </div>
          {thumb(
            props.signatureDataUrl,
            'settings.receipts.stamp.signAlt',
            'settings.receipts.stamp.signNone',
            'signature-thumb',
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button id="btn-signature-upload" variant="secondary" icon={Upload} onClick={() => signFile.current?.click()}>
            {t('settings.receipts.stamp.upload')}
          </Button>
          <input
            id="input-file-firma-presidente"
            ref={signFile}
            type="file"
            accept="image/*"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={pick('signature')}
          />
          <Button id="btn-signature-draw" variant="secondary" icon={PenTool} onClick={() => setPadOpen(true)}>
            {t('settings.receipts.stamp.draw')}
          </Button>
          <Button
            id="btn-signature-generate"
            variant="secondary"
            icon={Wand2}
            onClick={() => props.onGenerate('signature')}
          >
            {t('settings.receipts.stamp.generated')}
          </Button>
          {props.signatureDataUrl && (
            <Button id="btn-signature-remove" variant="ghost" icon={Trash2} onClick={() => props.onRemove('signature')}>
              {t('settings.receipts.stamp.remove')}
            </Button>
          )}
        </div>
        {show(
          'check-receipt-show-signature',
          'settings.receipts.stamp.signShow',
          config.showSignature,
          'showSignature',
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Slider
            id="range-signature-size"
            label={t('settings.receipts.stamp.size')}
            min={50}
            max={170}
            value={sign.scalePercent}
            display={`${sign.scalePercent}%`}
            onChange={(v) => setOverlay('signature', { scalePercent: v })}
          />
          <Slider
            id="range-signature-rotation"
            label={t('settings.receipts.stamp.rotation')}
            min={-20}
            max={20}
            value={sign.rotationDeg}
            display={`${sign.rotationDeg}°`}
            onChange={(v) => setOverlay('signature', { rotationDeg: v })}
          />
          <Slider
            id="range-signature-x"
            label={t('settings.receipts.stamp.offsetX')}
            min={-120}
            max={120}
            value={sign.offsetX}
            display={`${sign.offsetX} px`}
            onChange={(v) => setOverlay('signature', { offsetX: v })}
          />
          <Slider
            id="range-signature-y"
            label={t('settings.receipts.stamp.offsetY')}
            min={-60}
            max={60}
            value={sign.offsetY}
            display={`${sign.offsetY} px`}
            onChange={(v) => setOverlay('signature', { offsetY: v })}
          />
        </div>
      </section>

      <SignaturePadPanel
        open={padOpen}
        onClose={() => setPadOpen(false)}
        onUse={(url) => {
          setPadOpen(false);
          props.onDrawn(url);
        }}
      />
    </div>
  );
}

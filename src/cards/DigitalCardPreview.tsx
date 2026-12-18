// Pacchetto D-7 — disegno della tessera digitale, spostato così com'era dalla vecchia DigitalMemberCardModal.
// Resta fuori dal controllo di stile (src/ui/styleScope.ts): i colori dei temi e le posizioni in percentuale
// sono quelli della tessera stampata, non dell'interfaccia.
import { useRef, type JSX, type MouseEvent } from 'react';
import type { AssociationProfile, DigitalCardFieldId, DigitalCardThemePreset, Member } from '../types';
import { generateAsdEmblemDataUrl, resolveCardFieldTextValue, resolveDigitalCardConfig } from '../utils/digitalCard';
import { clickPercent } from './digitalCardPanel';
import type { CardOverrides } from './digitalCardDesign';

export type PlaceMode = 'field' | 'logo' | 'qr';

export interface DigitalCardPreviewProps {
  member: Member;
  profile: AssociationProfile;
  overrides: CardOverrides;
  label: string;
  /** Solo nel modello della tessera: clic per scegliere e spostare testi, stemma e bollino. */
  placing?: {
    mode: PlaceMode;
    fieldId: DigitalCardFieldId;
    onPickField(id: DigitalCardFieldId): void;
    onPickMode(mode: PlaceMode): void;
    onPlace(x: number, y: number): void;
  };
}

function themeBgStyle(preset: DigitalCardThemePreset): string {
  if (preset === 'usacli_sport_blue') return 'bg-linear-to-br from-slate-900 via-blue-900 to-blue-700 text-white';
  if (preset === 'gold_prestige') return 'bg-linear-to-br from-stone-900 via-stone-800 to-amber-900 text-white';
  if (preset === 'minimal_light') return 'bg-linear-to-br from-slate-50 to-slate-200 text-slate-900';
  return 'bg-linear-to-br from-emerald-950 via-emerald-800 to-slate-900 text-white';
}

export function DigitalCardPreview({
  member,
  profile,
  overrides,
  label,
  placing,
}: DigitalCardPreviewProps): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const cardConfig = resolveDigitalCardConfig(profile);
  const logoSrc =
    profile.logoImageDataUrl ||
    profile.stampImageDataUrl ||
    generateAsdEmblemDataUrl(profile.name, profile.affiliation);
  const custom = {
    cardNumber: overrides.cardNumber,
    insuranceLabel: overrides.insurance || undefined,
    expiryDate: overrides.expiry,
  };

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!placing || !ref.current) return;
    const { x, y } = clickPercent(ref.current.getBoundingClientRect(), e.clientX, e.clientY);
    placing.onPlace(x, y);
  };
  const pick = (e: MouseEvent, fn: () => void) => {
    if (!placing) return;
    e.stopPropagation();
    fn();
  };

  return (
    <div
      id="digital-card-live-preview"
      ref={ref}
      role="img"
      aria-label={label}
      onClick={onClick}
      className={`relative w-full aspect-[1.59/1] rounded-2xl shadow-xl overflow-hidden select-none border-2 border-slate-300 ${
        placing ? 'cursor-crosshair' : ''
      } ${themeBgStyle(cardConfig.themePreset)}`}
    >
      {cardConfig.backgroundDataUrl && (
        <img
          src={cardConfig.backgroundDataUrl}
          alt=""
          style={{ opacity: cardConfig.backgroundOpacity ?? 0.9 }}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      )}

      <div className="absolute inset-2.5 rounded-xl border border-white/25 pointer-events-none" />

      {cardConfig.showLogo && logoSrc && (
        <div
          onClick={(e) => pick(e, () => placing?.onPickMode('logo'))}
          style={{
            left: `${cardConfig.logoXPercent}%`,
            top: `${cardConfig.logoYPercent}%`,
            transform: `translate(-50%, -50%) scale(${(cardConfig.logoScalePercent || 100) / 100})`,
          }}
          className={`absolute w-14 h-14 flex items-center justify-center rounded-full transition-shadow ${
            placing?.mode === 'logo' ? 'ring-2 ring-amber-400 shadow-lg' : ''
          }`}
        >
          <img src={logoSrc} alt="" className="w-full h-full object-contain drop-shadow-md" />
        </div>
      )}

      {cardConfig.showQrVerificationBadge && (
        <div
          onClick={(e) => pick(e, () => placing?.onPickMode('qr'))}
          style={{
            left: `${cardConfig.qrXPercent}%`,
            top: `${cardConfig.qrYPercent}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className={`absolute w-14 h-14 bg-white p-1.5 rounded-lg shadow-md border border-slate-900 flex flex-col items-center justify-center ${
            placing?.mode === 'qr' ? 'ring-2 ring-amber-400' : ''
          }`}
        >
          <div className="grid grid-cols-5 gap-0.5 w-full h-full">
            {Array.from({ length: 25 }).map((_, i) => (
              <div key={i} className={i % 2 === 0 || i < 5 || i % 5 === 0 ? 'bg-slate-900' : 'bg-slate-100'} />
            ))}
          </div>
        </div>
      )}

      {cardConfig.fields.map((field) => {
        if (!field.visible) return null;
        const { prefix, value } = resolveCardFieldTextValue(field, member, profile, custom);
        const isSelected = placing?.mode === 'field' && placing.fieldId === field.id;
        const translateX = field.align === 'center' ? '-50%' : field.align === 'right' ? '-100%' : '0%';
        return (
          <div
            key={field.id}
            data-field-id={field.id}
            onClick={(e) => pick(e, () => placing?.onPickField(field.id))}
            style={{
              left: `${field.xPercent}%`,
              top: `${field.yPercent}%`,
              transform: `translate(${translateX}, 0)`,
              textAlign: field.align,
              color: field.color,
            }}
            className={`absolute px-1.5 py-0.5 rounded transition-all whitespace-nowrap ${
              placing ? 'cursor-pointer' : ''
            } ${isSelected ? 'ring-2 ring-amber-400 bg-black/30' : placing ? 'hover:bg-black/20' : ''}`}
          >
            {prefix && (
              <div
                style={{ fontSize: `${Math.max(8, Math.round(field.fontSize * 0.56))}px` }}
                className="font-bold uppercase tracking-wider opacity-80 leading-none mb-0.5"
              >
                {prefix}
              </div>
            )}
            <div
              style={{ fontSize: `${field.fontSize}px` }}
              className={`leading-tight ${
                field.id === 'memberName' || field.id === 'cardNumber' ? 'font-extrabold' : 'font-bold'
              } ${field.id === 'cardNumber' || field.id === 'fiscalCode' ? 'font-mono' : 'font-sans'}`}
            >
              {value}
            </div>
          </div>
        );
      })}
    </div>
  );
}

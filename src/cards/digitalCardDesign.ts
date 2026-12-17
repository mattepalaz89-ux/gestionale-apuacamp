// Pacchetto D-7 — modifiche al modello della tessera digitale (inventario §6 TDG-02…TDG-04).
// Ogni funzione parte dal profilo più recente e cambia solo ciò che serve: due persone sullo
// stesso account possono lavorare insieme senza perdere le modifiche dell'altra.
import type {
  AssociationProfile,
  DigitalCardFieldId,
  DigitalCardFieldPlacement,
  DigitalCardTemplateConfig,
  InsuranceType,
  Member,
} from '../types';
import {
  DEFAULT_INSURANCE_TYPE_LABELS,
  resolveDigitalCardConfig,
  resolveInsuranceTypeLabels,
} from '../utils/digitalCard';
import { formatIsoToDisplay, parseToIsoDate } from '../utils/dates';

export function patchCardConfig(
  profile: AssociationProfile,
  patch: Partial<DigitalCardTemplateConfig>,
): AssociationProfile {
  return { ...profile, digitalCardConfig: { ...resolveDigitalCardConfig(profile), ...patch } };
}

/** Le voci del modello com'erano: rimesse con `patchCardConfig` annullano una modifica. */
export function pickCardConfig<K extends keyof DigitalCardTemplateConfig>(
  profile: AssociationProfile,
  keys: K[],
): Pick<DigitalCardTemplateConfig, K> {
  const cfg = resolveDigitalCardConfig(profile);
  const out = {} as Pick<DigitalCardTemplateConfig, K>;
  for (const k of keys) out[k] = cfg[k];
  return out;
}

export function updateCardField(
  profile: AssociationProfile,
  fieldId: DigitalCardFieldId,
  patch: Partial<DigitalCardFieldPlacement>,
): AssociationProfile {
  const cfg = resolveDigitalCardConfig(profile);
  return patchCardConfig(profile, { fields: cfg.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)) });
}

export function setInsuranceLabel(profile: AssociationProfile, tier: InsuranceType, value: string): AssociationProfile {
  return { ...profile, insuranceTypeLabels: { ...resolveInsuranceTypeLabels(profile), [tier]: value } };
}

export function resetInsuranceLabels(profile: AssociationProfile): AssociationProfile {
  return { ...profile, insuranceTypeLabels: { ...DEFAULT_INSURANCE_TYPE_LABELS } };
}

export interface LogoSnapshot {
  logo: string | undefined;
  showLogo: boolean;
}

export function logoSnapshot(profile: AssociationProfile): LogoSnapshot {
  return { logo: profile.logoImageDataUrl, showLogo: resolveDigitalCardConfig(profile).showLogo };
}

export function applyLogoSnapshot(profile: AssociationProfile, snap: LogoSnapshot): AssociationProfile {
  return { ...patchCardConfig(profile, { showLogo: snap.showLogo }), logoImageDataUrl: snap.logo };
}

/** Numero, assicurazione scritta a mano e scadenza mostrati sulla tessera di un socio. */
export interface CardOverrides {
  cardNumber: string;
  insurance: string;
  expiry: string;
}

export function cardOverridesFor(member: Member, year: number): CardOverrides {
  return {
    cardNumber: member.membershipCardNumber || '',
    insurance: '',
    expiry: formatIsoToDisplay(member.expiryDate) || `31/12/${year}`,
  };
}

/** Numero o scadenza diversi da quelli che la finestra mostra all'apertura per il socio. */
export function memberCardChanged(member: Member, o: CardOverrides, year: number): boolean {
  const saved = cardOverridesFor(member, year);
  return saved.cardNumber !== o.cardNumber || saved.expiry !== o.expiry.trim();
}

/** La scadenza come si salva nella scheda del socio: ISO se è una data, altrimenti il testo scritto. */
export function expiryToStore(expiry: string): string {
  return parseToIsoDate(expiry.trim()) ?? expiry.trim();
}

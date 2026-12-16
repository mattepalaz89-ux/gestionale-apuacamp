// Regole di Impostazioni › Dati associazione (redesign 2b-13a, IMP-17). Si salvano solo i campi cambiati,
// partendo dal profilo più recente: un'altra persona sullo stesso account non perde le sue modifiche.
import type { MessageKey } from '../i18n';
import type { AssociationProfile } from '../types';

export interface AssociationForm {
  name: string;
  fiscalCode: string;
  affiliation: string;
  address: string;
  president: string;
  iban: string;
  email: string;
  phone: string;
  hasAdultMembers: boolean;
  showApuacampAttributionInDocs: boolean;
}

type TextKey = Exclude<keyof AssociationForm, 'hasAdultMembers' | 'showApuacampAttributionInDocs'>;
const TEXT_KEYS: readonly TextKey[] = [
  'name',
  'fiscalCode',
  'affiliation',
  'address',
  'president',
  'iban',
  'email',
  'phone',
];
const FLAG_KEYS = ['hasAdultMembers', 'showApuacampAttributionInDocs'] as const;

export type AssociationErrors = Partial<Record<keyof AssociationForm, MessageKey>>;

export function associationFormFor(p: AssociationProfile): AssociationForm {
  return {
    name: p.name ?? '',
    fiscalCode: p.fiscalCode ?? '',
    affiliation: p.affiliation ?? '',
    address: p.address ?? '',
    president: p.president ?? '',
    iban: p.iban ?? '',
    email: p.email ?? '',
    phone: p.phone ?? '',
    hasAdultMembers: Boolean(p.hasAdultMembers),
    showApuacampAttributionInDocs: Boolean(p.showApuacampAttributionInDocs),
  };
}

const clean = (key: TextKey, value: string): string =>
  key === 'iban' ? value.replace(/\s+/g, '').toUpperCase() : value.trim();

export function validateAssociationForm(f: AssociationForm): AssociationErrors {
  const errors: AssociationErrors = {};
  if (!f.name.trim()) errors.name = 'settings.association.nameError';
  if (!f.fiscalCode.trim()) errors.fiscalCode = 'settings.association.fiscalCodeError';
  const email = f.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'settings.association.emailError';
  return errors;
}

/** I campi che chi compila ha davvero cambiato rispetto a quando ha aperto la pagina. */
export function associationChanges(base: AssociationForm, form: AssociationForm): Partial<AssociationProfile> {
  const changes: Partial<AssociationProfile> = {};
  for (const key of TEXT_KEYS) {
    const value = clean(key, form[key]);
    if (value !== clean(key, base[key])) changes[key] = value;
  }
  for (const key of FLAG_KEYS) {
    if (form[key] !== base[key]) changes[key] = form[key];
  }
  return changes;
}

export function applyAssociationChanges(
  profile: AssociationProfile,
  changes: Partial<AssociationProfile>,
): AssociationProfile {
  return { ...profile, ...changes };
}

/**
 * Il profilo è cambiato altrove mentre la pagina era aperta: i campi che chi scrive non ha toccato
 * prendono il valore nuovo, quelli toccati restano come li ha scritti.
 */
export function rebaseAssociationForm(
  base: AssociationForm,
  form: AssociationForm,
  next: AssociationForm,
): AssociationForm {
  const out = { ...next };
  for (const key of TEXT_KEYS) if (form[key] !== base[key]) out[key] = form[key];
  for (const key of FLAG_KEYS) if (form[key] !== base[key]) out[key] = form[key];
  return out;
}

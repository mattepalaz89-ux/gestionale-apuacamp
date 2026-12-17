// Regole della configurazione guidata (redesign D-8, WIZ-01): bozza con le liste predefinite e salvataggio dei soli campi cambiati.
import type { AssociationProfile } from '../types';
import {
  deriveAssociationId,
  DEFAULT_AGE_GROUPS,
  DEFAULT_CARD_TYPES,
  DEFAULT_CASH_CATEGORIES,
  DEFAULT_DEADLINE_TEMPLATES_GENERIC_ASD,
  DEFAULT_DEADLINE_TEMPLATES_US_ACLI,
  DEFAULT_EVENT_CATEGORIES,
} from '../utils/migrations';

/** Campi che la configurazione guidata può cambiare. */
export const WIZARD_KEYS = [
  'name',
  'legalType',
  'fiscalCode',
  'president',
  'address',
  'email',
  'phone',
  'iban',
  'activeYear',
  'hasAdultMembers',
  'showApuacampAttributionInDocs',
  'affiliation',
  'deadlinePreset',
  'deadlineTemplates',
  'cardTypes',
  'ageGroups',
  'cashCategories',
  'eventCategories',
] as const satisfies readonly (keyof AssociationProfile)[];

export const DEFAULT_ASSOCIATION_NAME = 'Associazione Sportiva Dilettantistica';

const copyOr = <T extends object>(list: T[] | undefined, fallback: readonly T[]): T[] =>
  list && list.length > 0 ? list : fallback.map((item) => ({ ...item }));

/** Bozza da modificare: le liste vuote diventano quelle predefinite (copiate). */
export function wizardDraftFrom(profile: AssociationProfile): AssociationProfile {
  return {
    ...profile,
    cardTypes: copyOr(profile.cardTypes, DEFAULT_CARD_TYPES),
    ageGroups: copyOr(profile.ageGroups, DEFAULT_AGE_GROUPS),
    cashCategories: copyOr(profile.cashCategories, DEFAULT_CASH_CATEGORIES),
    eventCategories: copyOr(profile.eventCategories, DEFAULT_EVENT_CATEGORIES),
  };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Solo i campi cambiati rispetto al profilo di partenza, più configurazione completata e id dell'associazione. */
export function wizardPatch(original: AssociationProfile, draft: AssociationProfile): Partial<AssociationProfile> {
  const cleaned: AssociationProfile = { ...draft, name: draft.name.trim() || DEFAULT_ASSOCIATION_NAME };
  const patch: Record<string, unknown> = {};
  for (const key of WIZARD_KEYS) {
    if (!same(original[key], cleaned[key])) patch[key] = cleaned[key];
  }
  return {
    ...(patch as Partial<AssociationProfile>),
    onboardingCompleted: true,
    associationId: deriveAssociationId({ ...original, ...patch }),
  };
}

/** I valori di adesso delle chiavi indicate (per «Annulla»). */
export function pickProfile(
  profile: AssociationProfile,
  keys: readonly (keyof AssociationProfile)[],
): Partial<AssociationProfile> {
  const out: Record<string, unknown> = {};
  for (const key of keys) out[key] = profile[key];
  return out as Partial<AssociationProfile>;
}

/** «Ci sono anche soci adulti»: acceso aggiunge il gruppo «Adulti (18+ anni)» se manca. */
export function setAdultMembers(draft: AssociationProfile, on: boolean): AssociationProfile {
  const groups = [...(draft.ageGroups ?? [])];
  if (on && !groups.some((g) => g.id.toLowerCase() === 'adulti')) {
    groups.push({ id: 'Adulti', label: 'Adulti (18+ anni)', minAge: 18, maxAge: 99 });
  }
  return { ...draft, hasAdultMembers: on, ageGroups: groups };
}

export type DeadlinePreset = NonNullable<AssociationProfile['deadlinePreset']>;

/** Modello di scadenze: imposta il modello e ne copia le scadenze. */
export function selectDeadlinePreset(draft: AssociationProfile, preset: DeadlinePreset): AssociationProfile {
  const templates = preset === 'us_acli' ? DEFAULT_DEADLINE_TEMPLATES_US_ACLI : DEFAULT_DEADLINE_TEMPLATES_GENERIC_ASD;
  return { ...draft, deadlinePreset: preset, deadlineTemplates: templates.map((d) => ({ ...d })) };
}

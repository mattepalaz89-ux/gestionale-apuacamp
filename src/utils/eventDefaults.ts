import type { AssociationProfile } from '../types';
import { affiliationBodyName } from './affiliation';

export interface NewEventFormDefaults {
  location: string;
  ageGroups: string;
  conditions: string;
  depositDefault: number;
  memberPrice: number;
  nonMemberPrice: number;
}

/**
 * FIX 10 — Valori proposti nel modulo "Nuovo evento".
 * Vengono SOLO dai dati dell'associazione (ente di affiliazione, fasce d'età configurate).
 * Luogo, prezzi e caparra restano vuoti/0: si inseriscono a mano.
 * MAI scrivere nel codice luoghi, prezzi o enti di un'associazione specifica.
 */
export function newEventFormDefaults(
  profile?: Pick<AssociationProfile, 'affiliation' | 'ageGroups'> | null
): NewEventFormDefaults {
  const body = affiliationBodyName(profile);
  const ageGroups = (profile?.ageGroups || [])
    .map((g) => (g?.label || '').trim())
    .filter(Boolean)
    .join(', ');
  return {
    location: '',
    ageGroups,
    conditions: `Tessera ${body || 'associativa'} in corso di validità, caparra alla prenotazione.`,
    depositDefault: 0,
    memberPrice: 0,
    nonMemberPrice: 0,
  };
}

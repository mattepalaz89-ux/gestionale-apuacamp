// Coperture e fasce d'età dell'associazione, con quelle di sempre se non ne ha (stesse regole di MembersView prima della 2b-6).
import type { AssociationProfile } from '../types';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';

export interface Option {
  id: string;
  label: string;
}

export function cardTypeOptions(profile: AssociationProfile): Option[] {
  if (Array.isArray(profile.cardTypes) && profile.cardTypes.length > 0) return profile.cardTypes;
  return (['Gold', 'Platinum', 'Summer', 'Base'] as const).map((id) => ({
    id,
    label: getInsuranceDisplayLabel(id, profile),
  }));
}

export function ageGroupOptions(profile: AssociationProfile): Option[] {
  const base: Option[] =
    Array.isArray(profile.ageGroups) && profile.ageGroups.length > 0
      ? [...profile.ageGroups]
      : [
          { id: '3-6', label: '3-6 anni' },
          { id: '6-11', label: '6-11 anni' },
          { id: '11-14', label: '11-14 anni' },
        ];
  if (profile.hasAdultMembers && !base.some((g) => g.id.toLowerCase() === 'adulti')) {
    base.push({ id: 'Adulti', label: 'Adulti (18+ anni)' });
  }
  return base;
}

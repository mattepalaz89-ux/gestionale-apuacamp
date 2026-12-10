// Modulo "Nuovo evento" / "Modifica evento" (redesign 2b-1e): valori come testo dei campi, controlli, conversione.
import type { AssociationProfile, EventDiscountType, EventItem } from '../types';
import { newEventFormDefaults } from '../utils/eventDefaults';
import { DEFAULT_EVENT_CATEGORIES } from '../utils/migrations';
import { eventCategoryLabel } from './format';
import { readAmount, type FormErrors } from './reportForms';

export interface EventFormValues {
  name: string;
  category: string;
  date: string;
  status: EventItem['status'];
  location: string;
  ageGroups: string;
  memberPrice: string;
  nonMemberPrice: string;
  depositDefault: string;
  staffCount: string;
  discountType: EventDiscountType;
  discountValue: string;
  discountLabel: string;
  conditions: string;
  notes: string;
}

export type EventFormField = 'name' | 'memberPrice' | 'nonMemberPrice' | 'depositDefault' | 'staffCount' | 'discountValue';

/** Numero mostrato nel campo: "150,5" invece di "150.5". */
export const amountText = (n: number): string => String(n).replace('.', ',');

/** Importo di un campo: vuoto = 0; NaN se non è un numero valido. */
export const amountOf = (raw: string): number => (raw.trim() === '' ? 0 : readAmount(raw));

const badAmount = (raw: string): boolean => {
  const n = amountOf(raw);
  return Number.isNaN(n) || n < 0;
};

export function newEventForm(profile: AssociationProfile): EventFormValues {
  const d = newEventFormDefaults(profile);
  return {
    name: '',
    category: eventCategoryOptions(profile)[0]?.value ?? 'rifugio',
    date: `${profile.activeYear}-05-15`,
    status: 'aperto',
    location: d.location,
    ageGroups: d.ageGroups,
    memberPrice: amountText(d.memberPrice),
    nonMemberPrice: amountText(d.nonMemberPrice),
    depositDefault: amountText(d.depositDefault),
    staffCount: '3',
    discountType: 'none',
    discountValue: '0',
    discountLabel: '',
    conditions: d.conditions,
    notes: '',
  };
}

export function eventFormFrom(ev: EventItem): EventFormValues {
  return {
    name: ev.name,
    category: ev.category,
    date: ev.date,
    status: ev.status,
    location: ev.location,
    ageGroups: ev.ageGroups || '',
    memberPrice: amountText(ev.memberPrice),
    nonMemberPrice: amountText(ev.nonMemberPrice),
    depositDefault: amountText(ev.depositDefault ?? Math.round(ev.memberPrice / 2)),
    staffCount: String(ev.targetStaffCount || 3),
    discountType: ev.defaultDiscountType || 'none',
    discountValue: amountText(ev.defaultDiscountValue || 0),
    discountLabel: ev.defaultDiscountLabel || '',
    conditions: ev.conditions || '',
    notes: ev.notes || '',
  };
}

export function validateEvent(v: EventFormValues): FormErrors<EventFormField> {
  const errors: FormErrors<EventFormField> = {};
  if (!v.name.trim()) errors.name = 'events.eventForm.errors.name';
  if (badAmount(v.memberPrice)) errors.memberPrice = 'events.eventForm.errors.amount';
  if (badAmount(v.nonMemberPrice)) errors.nonMemberPrice = 'events.eventForm.errors.amount';
  if (badAmount(v.depositDefault)) errors.depositDefault = 'events.eventForm.errors.amount';
  if (!/^\s*\d+\s*$/.test(v.staffCount) || Number(v.staffCount) < 1) errors.staffCount = 'events.eventForm.errors.staff';
  if (v.discountType !== 'none') {
    if (badAmount(v.discountValue)) errors.discountValue = 'events.eventForm.errors.amount';
    else if (v.discountType === 'percent' && amountOf(v.discountValue) > 100) errors.discountValue = 'events.eventForm.errors.percent';
  }
  return errors;
}

/** Campi dell'evento salvati dal modulo (stessi di prima); da chiamare dopo validateEvent senza errori. */
export function eventFromForm(v: EventFormValues): Omit<EventItem, 'id'> {
  const discounted = v.discountType !== 'none';
  return {
    name: v.name.trim(),
    category: v.category,
    date: v.date,
    location: v.location.trim(),
    ageGroups: v.ageGroups.trim(),
    conditions: v.conditions.trim(),
    depositDefault: amountOf(v.depositDefault) || 0,
    memberPrice: amountOf(v.memberPrice) || 0,
    nonMemberPrice: amountOf(v.nonMemberPrice) || 0,
    status: v.status,
    targetStaffCount: Number(v.staffCount) || 3,
    notes: v.notes.trim(),
    defaultDiscountType: v.discountType,
    defaultDiscountValue: discounted ? amountOf(v.discountValue) || 0 : 0,
    defaultDiscountLabel: discounted ? v.discountLabel.trim() : '',
  };
}

/** Tipi di evento dell'associazione (Impostazioni), più quello dell'evento se non è più in elenco. */
export function eventCategoryOptions(profile: AssociationProfile, current?: string): { value: string; label: string }[] {
  const list = profile.eventCategories?.length ? profile.eventCategories : DEFAULT_EVENT_CATEGORIES;
  const options = list.map((c) => ({ value: c.id, label: eventCategoryLabel(c.id, { ...profile, eventCategories: list }) }));
  if (current && !options.some((o) => o.value === current)) {
    options.push({ value: current, label: eventCategoryLabel(current, profile) });
  }
  return options;
}

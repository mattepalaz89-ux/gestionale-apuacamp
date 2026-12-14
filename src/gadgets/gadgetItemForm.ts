// Articolo del catalogo gadget (pacchetto D-1): stessi campi di "Aggiungi articolo", ora anche per "Modifica".
import type { GadgetItem } from '../types';
import type { MessageKey } from '../i18n';

export type GadgetCategory = GadgetItem['category'];
export const GADGET_CATEGORIES: readonly GadgetCategory[] = ['abbigliamento', 'accessori', 'attrezzatura'];

export interface GadgetItemFormValues {
  name: string;
  category: GadgetCategory;
  unitPrice: string;
  variants: string;
  stockCount: string;
}

export interface GadgetItemFormErrors {
  name?: MessageKey;
  unitPrice?: MessageKey;
  stockCount?: MessageKey;
}

export function emptyGadgetItemForm(): GadgetItemFormValues {
  return {
    name: '',
    category: 'abbigliamento',
    unitPrice: '15',
    variants: 'Taglie: 6-8, 9-11, 12-14, S, M, L',
    stockCount: '25',
  };
}

const money = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ','));

export function gadgetItemFormFor(item: GadgetItem): GadgetItemFormValues {
  return {
    name: item.name,
    category: item.category,
    unitPrice: money(Number(item.unitPrice) || 0),
    variants: item.variants || '',
    stockCount: String(Number(item.stockCount) || 0),
  };
}

const parse = (s: string): number => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

export function validateGadgetItemForm(v: GadgetItemFormValues): {
  item?: Omit<GadgetItem, 'id'>;
  errors: GadgetItemFormErrors;
} {
  const errors: GadgetItemFormErrors = {};
  const name = v.name.trim();
  const unitPrice = parse(v.unitPrice);
  const stockCount = parse(v.stockCount);
  if (!name) errors.name = 'gadgets.item.nameError';
  if (!Number.isFinite(unitPrice) || unitPrice < 0) errors.unitPrice = 'gadgets.item.priceError';
  if (!Number.isInteger(stockCount) || stockCount < 0) errors.stockCount = 'gadgets.item.stockError';
  if (Object.keys(errors).length > 0) return { errors };
  return {
    item: {
      name,
      category: v.category,
      unitPrice: Math.round(unitPrice * 100) / 100,
      variants: v.variants.trim(),
      stockCount,
    },
    errors,
  };
}

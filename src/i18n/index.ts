import { it, type Messages } from './it';

type Plural = { readonly one: string; readonly other: string };
type Params = Record<string, string | number>;

/** Percorsi "a.b.c" di tutti i testi semplici (esclusi i plurali). */
export type MessageKey = LeafPaths<Messages>;
/** Percorsi "a.b" dei testi con forma singolare/plurale. */
export type PluralKey = PluralPaths<Messages>;

type LeafPaths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : T[K] extends Plural ? never : `${K}.${LeafPaths<T[K]>}`;
}[keyof T & string];

type PluralPaths<T> = {
  [K in keyof T & string]: T[K] extends string ? never : T[K] extends Plural ? K : `${K}.${PluralPaths<T[K]>}`;
}[keyof T & string];

const LOCALE = 'it-IT';

function lookup(key: string): unknown {
  let node: unknown = it;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object' || !(part in node)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

/** Testo per la chiave; una chiave inesistente restituisce la chiave stessa (si vede, non blocca l'app). */
export function t(key: MessageKey, params?: Params): string {
  const value = lookup(key);
  return typeof value === 'string' ? fill(value, params) : key;
}

const pluralRules = new Intl.PluralRules(LOCALE);

/** Testo singolare/plurale scelto con Intl.PluralRules; `count` è sempre disponibile come {count}. */
export function tPlural(key: PluralKey, count: number, params?: Params): string {
  const value = lookup(key) as Plural | undefined;
  if (!value || typeof value !== 'object') return key;
  const form = pluralRules.select(count) === 'one' ? value.one : value.other;
  return fill(form, { ...params, count });
}

const currency = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Importo in euro, es. 12345.6 → "12.345,60 €". */
export function formatCurrency(amount: number): string {
  return currency.format(amount);
}

const dateShort = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateLong = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

/** Data 'YYYY-MM-DD' (letta come data locale, non UTC) → '05/03/2027' o '5 marzo 2027'; non valida → ''. */
export function formatDate(isoDate: string, style: 'short' | 'long' = 'short'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return '';
  return (style === 'long' ? dateLong : dateShort).format(date);
}

const monthLong = new Intl.DateTimeFormat(LOCALE, { month: 'long' });
const monthShort = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const percent = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 });

/** Mese 1–12 con l'iniziale maiuscola: 3 → "Marzo" o "Mar". */
export function formatMonth(month: number, style: 'long' | 'short' = 'long'): string {
  const name = (style === 'long' ? monthLong : monthShort).format(new Date(2000, month - 1, 1)).replace('.', '');
  return name.charAt(0).toLocaleUpperCase(LOCALE) + name.slice(1);
}

/** Quota fra 0 e 1 come percentuale intera: 0.6 → "60%". */
export function formatPercent(share: number): string {
  return percent.format(share);
}

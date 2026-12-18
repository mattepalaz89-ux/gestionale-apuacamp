// Regole dell'elenco delle domande dei Moduli Google (redesign D-8, SOC-08, SOC-27).
import type { GoogleFormFieldConfig, GoogleFormQuestionType, GoogleFormTargetArea } from '../types';

export const ALL_FORM_AREAS: GoogleFormTargetArea[] = ['tesseramento', 'evento', 'gadget'];

/** Le domande che finiscono nel modulo di questo tipo: quelle «in ogni modulo» più quelle del tipo. */
export const visibleFields = (fields: GoogleFormFieldConfig[], type: GoogleFormTargetArea): GoogleFormFieldConfig[] =>
  fields.filter((f) => f.isStandardForAllForms || f.applicableAreas.includes(type));

/** Domande incluse (non escluse a mano) nel modulo di questo tipo. */
export const activeCount = (fields: GoogleFormFieldConfig[], type: GoogleFormTargetArea): number =>
  visibleFields(fields, type).filter((f) => f.enabledByDefault !== false).length;

export function moveField(
  fields: GoogleFormFieldConfig[],
  id: string,
  direction: 'up' | 'down',
): GoogleFormFieldConfig[] {
  const from = fields.findIndex((f) => f.id === id);
  const to = direction === 'up' ? from - 1 : from + 1;
  if (from === -1 || to < 0 || to >= fields.length) return fields;
  const copy = [...fields];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export const removeField = (fields: GoogleFormFieldConfig[], id: string): GoogleFormFieldConfig[] =>
  fields.filter((f) => f.id !== id);

/**
 * «Annulla» di «Togli»: rimette la domanda `id` (presa da `before`) nell'elenco più recente,
 * subito dopo la domanda che la precedeva e che c'è ancora (altrimenti in cima).
 * Le altre domande, anche se cambiate nel frattempo, restano come sono.
 */
export function restoreField(
  latest: GoogleFormFieldConfig[],
  before: GoogleFormFieldConfig[],
  id: string,
): GoogleFormFieldConfig[] {
  if (latest.some((f) => f.id === id)) return latest;
  const index = before.findIndex((f) => f.id === id);
  if (index < 0) return latest;
  let at = 0;
  for (let i = index - 1; i >= 0; i--) {
    const pos = latest.findIndex((f) => f.id === before[i].id);
    if (pos >= 0) {
      at = pos + 1;
      break;
    }
  }
  return [...latest.slice(0, at), before[index], ...latest.slice(at)];
}

export const patchField = (
  fields: GoogleFormFieldConfig[],
  id: string,
  patch: Partial<GoogleFormFieldConfig>,
): GoogleFormFieldConfig[] => fields.map((f) => (f.id === id ? { ...f, ...patch } : f));

export const parseOptions = (text: string): string[] =>
  text
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

/** Solo scelta multipla e caselle hanno le opzioni. */
export const hasOptions = (type: GoogleFormQuestionType): boolean => type === 'radio' || type === 'checkbox';

export interface CustomFieldInput {
  title: string;
  description: string;
  type: GoogleFormQuestionType;
  options: string;
  required: boolean;
  /** «In ogni modulo»: vale per soci, eventi e gadget. */
  standard: boolean;
}

export function newCustomField(input: CustomFieldInput, type: GoogleFormTargetArea, id: string): GoogleFormFieldConfig {
  const options = hasOptions(input.type) ? parseOptions(input.options) : [];
  return {
    id,
    title: input.title.trim(),
    description: input.description.trim() || undefined,
    questionType: input.type,
    options: options.length > 0 ? options : undefined,
    required: input.required,
    isStandardForAllForms: input.standard,
    applicableAreas: input.standard ? [...ALL_FORM_AREAS] : [type],
    enabledByDefault: true,
    mapsTo: 'notesConditions',
  };
}

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Aggiunge una domanda suggerita; se c'è già una domanda con lo stesso titolo non cambia niente. */
export function addSuggested(
  fields: GoogleFormFieldConfig[],
  tpl: Omit<GoogleFormFieldConfig, 'id'>,
  id: string,
): { fields: GoogleFormFieldConfig[]; added: boolean } {
  if (fields.some((f) => sameTitle(f.title, tpl.title))) return { fields, added: false };
  return { fields: [...fields, { ...tpl, id }], added: true };
}

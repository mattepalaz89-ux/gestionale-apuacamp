// Pagina Associazione › Scadenze (redesign 2b-8): regole pure.
// Gli aggiornatori del profilo sono quelli del vecchio CriticalDeadlinesWidget, spostati qui per provarli
// e per l'«Annulla» (rimettono una scadenza manuale o nascosta senza sovrascrivere il resto del profilo).
import type {
  AssemblyMeeting,
  AssociationProfile,
  CriticalDeadlineCategory,
  CriticalDeadlineItem,
  CustomCriticalDeadline,
  DeadlineOverrideRecord,
  GrantItem,
} from '../types';
import type { MessageKey } from '../i18n';
import { formatIsoToDisplay, nextOccurrenceIso, parseToIsoDate } from '../utils/dates';

export const DEADLINE_CATEGORY_IDS: readonly CriticalDeadlineCategory[] = [
  'fisco_inps',
  'affiliazione_tesserini',
  'bilancio_governance',
  'bandi_contributi',
];

export type SimulationPreset = 'real' | 'sim_affiliazione' | 'sim_bilancio' | 'sim_fisco_settembre';
export const SIMULATION_PRESETS: readonly SimulationPreset[] = [
  'real',
  'sim_affiliazione',
  'sim_bilancio',
  'sim_fisco_settembre',
];

/** Data con cui si calcolano le scadenze: oggi, oppure un giorno dell'anno attivo per provare la linea del tempo. */
export function referenceDateFor(preset: SimulationPreset, year: number, now: Date): Date {
  if (preset === 'sim_affiliazione') return new Date(year, 0, 25);
  if (preset === 'sim_bilancio') return new Date(year, 3, 22);
  if (preset === 'sim_fisco_settembre') return new Date(year, 7, 30);
  return now;
}

export interface DeadlineFilters {
  category: 'ALL' | CriticalDeadlineCategory;
  showResolved: boolean;
}

export function filterDeadlines(items: CriticalDeadlineItem[], f: DeadlineFilters): CriticalDeadlineItem[] {
  return items.filter((d) => (f.category === 'ALL' || d.category === f.category) && (f.showResolved || !d.isCompleted));
}

export function deadlineCounts(items: CriticalDeadlineItem[]): { overdue: number; urgent: number; done: number } {
  let overdue = 0;
  let urgent = 0;
  let done = 0;
  for (const d of items) {
    if (d.isCompleted) done++;
    else if (d.status === 'overdue') overdue++;
    else if (d.status === 'urgent') urgent++;
  }
  return { overdue, urgent, done };
}

const overrides = (p: AssociationProfile) => ({ ...(p.deadlineOverrides || {}) });

export function toggleDeadlineDone(p: AssociationProfile, id: string): AssociationProfile {
  const current = p.completedDeadlineIds || [];
  const wasDone = current.includes(id);
  const ov = overrides(p);
  if (ov[id]) ov[id] = { ...ov[id], isCompleted: !wasDone };
  return {
    ...p,
    completedDeadlineIds: wasDone ? current.filter((x) => x !== id) : [...current, id],
    deadlineOverrides: ov,
  };
}

export function resolveDeadline(p: AssociationProfile, id: string, note: string, today: string): AssociationProfile {
  const current = p.completedDeadlineIds || [];
  const ov = overrides(p);
  const record: DeadlineOverrideRecord = {
    ...ov[id],
    deadlineId: id,
    resolutionNote: note.trim() || 'Risolto e archiviato',
    isCompleted: true,
    updatedAt: today,
  };
  return {
    ...p,
    completedDeadlineIds: current.includes(id) ? current : [...current, id],
    deadlineOverrides: { ...ov, [id]: record },
  };
}

export function postponeDeadline(
  p: AssociationProfile,
  id: string,
  date: string,
  note: string,
  today: string,
): AssociationProfile {
  const ov = overrides(p);
  const existing = ov[id];
  const record: DeadlineOverrideRecord = {
    ...existing,
    deadlineId: id,
    customDueDate: date,
    resolutionNote: note.trim() || existing?.resolutionNote || `Rimandata al ${formatIsoToDisplay(date)}`,
    isCompleted: false,
    updatedAt: today,
  };
  return {
    ...p,
    completedDeadlineIds: (p.completedDeadlineIds || []).filter((x) => x !== id),
    deadlineOverrides: { ...ov, [id]: record },
  };
}

export function hideProposedDeadline(p: AssociationProfile, id: string, today: string): AssociationProfile {
  const ov = overrides(p);
  return { ...p, deadlineOverrides: { ...ov, [id]: { ...ov[id], deadlineId: id, isHidden: true, updatedAt: today } } };
}

/** «Annulla» dopo «Nascondi»: solo quella scadenza torna visibile. */
export function unhideProposedDeadline(p: AssociationProfile, id: string): AssociationProfile {
  const ov = overrides(p);
  if (!ov[id]?.isHidden) return p;
  return { ...p, deadlineOverrides: { ...ov, [id]: { ...ov[id], isHidden: false } } };
}

export function restoreHiddenDeadlines(p: AssociationProfile): AssociationProfile {
  const ov = overrides(p);
  for (const key of Object.keys(ov)) {
    if (ov[key]?.isHidden) ov[key] = { ...ov[key], isHidden: false };
  }
  return { ...p, deadlineOverrides: ov };
}

export function hiddenDeadlinesCount(p: AssociationProfile): number {
  return Object.values(p.deadlineOverrides || {}).filter((ov) => ov?.isHidden).length;
}

export function deleteCustomDeadline(p: AssociationProfile, id: string): AssociationProfile {
  return {
    ...p,
    customDeadlines: (p.customDeadlines || []).filter((c) => c.id !== id),
    completedDeadlineIds: (p.completedDeadlineIds || []).filter((x) => x !== id),
  };
}

/** «Annulla» dopo l'eliminazione: la scadenza torna al suo posto, con lo stato «fatta» se lo era. */
export function restoreCustomDeadline(
  p: AssociationProfile,
  deadline: CustomCriticalDeadline,
  index: number,
  wasDone: boolean,
): AssociationProfile {
  const list = p.customDeadlines || [];
  if (list.some((c) => c.id === deadline.id)) return p;
  const at = Math.max(0, Math.min(index, list.length));
  const done = p.completedDeadlineIds || [];
  return {
    ...p,
    customDeadlines: [...list.slice(0, at), deadline, ...list.slice(at)],
    completedDeadlineIds: wasDone && !done.includes(deadline.id) ? [...done, deadline.id] : done,
  };
}

export interface DeadlineForm {
  title: string;
  description: string;
  dueDate: string;
  category: CriticalDeadlineCategory;
  recurrenceLabel: string;
  createGrant: boolean;
  promoter: string;
  amount: string;
}

export type DeadlineTarget =
  | { kind: 'new' }
  | { kind: 'custom'; id: string }
  | { kind: 'proposed'; item: CriticalDeadlineItem };

export type DeadlineFormErrors = Partial<Record<'title' | 'dueDate' | 'amount', MessageKey>>;

export function deadlineFormFor(target: DeadlineTarget, p: AssociationProfile, today: string): DeadlineForm {
  const base: DeadlineForm = {
    title: '',
    description: '',
    dueDate: nextOccurrenceIso(12, 31, new Date(`${today}T12:00:00`)),
    category: 'bandi_contributi',
    recurrenceLabel: 'Bando / Scadenza Fissa',
    createGrant: true,
    promoter: 'Regione / Ente Erogatore',
    amount: '5000',
  };
  if (target.kind === 'custom') {
    const c = (p.customDeadlines || []).find((x) => x.id === target.id);
    if (!c) return base;
    return {
      ...base,
      title: c.title,
      description: c.description,
      dueDate: c.dueDate,
      category: c.category,
      recurrenceLabel: c.recurrenceLabel || 'Scadenza Manuale',
      createGrant: false,
      promoter: c.promoter || base.promoter,
      amount: String(c.requestedAmount || 5000),
    };
  }
  if (target.kind === 'proposed') {
    const { item } = target;
    const ov = p.deadlineOverrides?.[item.id];
    return {
      ...base,
      title: ov?.customTitle || item.title,
      description: ov?.customDescription || item.description.replace(/^\[Nota registrata: ".*?"\] — /, ''),
      dueDate: item.dueDate,
      category: item.category,
      recurrenceLabel: ov?.customDueDateLabel || 'Data Scelta ASD',
      createGrant: false,
    };
  }
  return base;
}

const parseAmount = (s: string): number => Number(s.trim().replace(',', '.'));

export function validateDeadlineForm(f: DeadlineForm): DeadlineFormErrors {
  const errors: DeadlineFormErrors = {};
  if (!f.title.trim()) errors.title = 'deadlines.form.titleError';
  if (!f.dueDate || !parseToIsoDate(f.dueDate)) errors.dueDate = 'deadlines.form.dateError';
  if (f.category === 'bandi_contributi' && f.createGrant) {
    const n = parseAmount(f.amount);
    if (f.amount.trim() === '' || !Number.isFinite(n) || n < 0) errors.amount = 'deadlines.form.amountError';
  }
  return errors;
}

export interface DeadlineSaveResult {
  profile: AssociationProfile;
  /** Bando da creare in Bandi (nuova scadenza di categoria bando con «Crea anche il bando»). */
  grant?: Omit<GrantItem, 'id'>;
  /** Assemblea di rendiconto da aggiornare quando cambia la data dell'assemblea di bilancio. */
  assembly?: AssemblyMeeting;
}

export function saveDeadlineForm(
  p: AssociationProfile,
  assemblies: AssemblyMeeting[],
  target: DeadlineTarget,
  f: DeadlineForm,
  today: string,
  makeId: () => string,
): DeadlineSaveResult {
  const title = f.title.trim();
  const desc = f.description.trim();
  if (target.kind === 'proposed') {
    const id = target.item.id;
    const ov = overrides(p);
    const record: DeadlineOverrideRecord = {
      ...ov[id],
      deadlineId: id,
      customTitle: title,
      customDescription: desc,
      customDueDate: f.dueDate,
      customDueDateLabel: f.recurrenceLabel.trim() || 'Data Scelta ASD',
      isPermanentDateChange: true,
      isHidden: false,
      updatedAt: today,
    };
    const result: DeadlineSaveResult = { profile: { ...p, deadlineOverrides: { ...ov, [id]: record } } };
    if (id === 'std-assemblea-bilancio') {
      const asm = assemblies.find((a) => a.type === 'ordinaria_rendiconto');
      if (asm)
        result.assembly = { ...asm, title: title || asm.title, scheduledDate: f.dueDate, approvalDeadline: f.dueDate };
    }
    return result;
  }
  if (target.kind === 'custom') {
    return {
      profile: {
        ...p,
        customDeadlines: (p.customDeadlines || []).map((c) =>
          c.id === target.id
            ? {
                ...c,
                title,
                description: desc || 'Scadenza personalizzata inserita manualmente nello scadenziario ASD.',
                dueDate: f.dueDate,
                category: f.category,
                recurrenceLabel: f.recurrenceLabel.trim() || 'Scadenza Manuale',
              }
            : c,
        ),
      },
    };
  }
  const isGrant = f.category === 'bandi_contributi';
  const amount = isGrant ? parseAmount(f.amount) || 0 : 0;
  const promoter = f.promoter.trim();
  const custom: CustomCriticalDeadline = {
    id: makeId(),
    title,
    description:
      desc ||
      (isGrant
        ? `Scadenza bando inserita manualmente (${promoter || 'Ente'}${amount > 0 ? ` · Importo: € ${f.amount.trim()}` : ''}).`
        : 'Scadenza personalizzata inserita manualmente nello scadenziario ASD.'),
    dueDate: f.dueDate,
    category: f.category,
    recurrenceLabel: f.recurrenceLabel.trim() || 'Scadenza Manuale',
    promoter: isGrant ? promoter : undefined,
    requestedAmount: isGrant ? amount : undefined,
  };
  const result: DeadlineSaveResult = {
    profile: { ...p, customDeadlines: [custom, ...(p.customDeadlines || [])] },
  };
  if (isGrant && f.createGrant) {
    result.grant = {
      title,
      promoter: promoter || 'Ente Promotore',
      submissionDeadline: f.dueDate,
      reportingDeadline: '',
      status: 'in_preparazione',
      requestedAmount: amount,
      approvedAmount: 0,
      keyCharacteristics: desc || 'Inserito manualmente dallo scadenziario.',
      usefulContacts: '',
      documents: [],
      notes: `Scadenza inserita manualmente: ${formatIsoToDisplay(f.dueDate)}`,
    };
  }
  return result;
}

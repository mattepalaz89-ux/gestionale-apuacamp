// Pagina Associazione › Assemblee e cariche (redesign 2b-10): regole pure dei pannelli.
// Le regole di prima (GovernanceView) restano uguali: stessi dati salvati, stesse soglie
// (carica «in scadenza» entro 60 giorni), stesso testo del verbale ma con le date come 15/05/2027.
// In più l'«Annulla» dopo l'eliminazione di una carica.
import type { AppState, AssemblyMeeting, AssociationProfile, AssociationRole, GovernanceRoleCategory } from '../types';
import type { MessageKey } from '../i18n';
import { addYearsIso, formatIsoToDisplay, todayIso } from '../utils/dates';
import { diffDays, parseAnyDate } from '../utils/notifications';
import { approvalAssemblyDates, approvalAssemblyTitle } from '../utils/assemblies';

export const ROLE_CATEGORY_IDS: readonly GovernanceRoleCategory[] = [
  'consiglio_direttivo',
  'tutela_minori_safeguarding',
  'sicurezza_rspp',
  'revisore_altro',
];
export const ASSEMBLY_TYPES: readonly AssemblyMeeting['type'][] = [
  'ordinaria_rendiconto',
  'consiglio_direttivo',
  'straordinaria',
];
export const ASSEMBLY_STATUSES: readonly AssemblyMeeting['status'][] = [
  'da_convocare',
  'convocata',
  'svolta_approvata',
];

/** Giorni entro cui una carica è «in scadenza» (come prima). */
export const ROLE_EXPIRING_DAYS = 60;

export type RoleStatusKind = 'missing' | 'expired' | 'expiring' | 'ok';

const isToVerify = (r: AssociationRole) => r.personName.toLowerCase().includes('da verificare');

export function roleStatus(role: AssociationRole, now: Date): { kind: RoleStatusKind; days: number | null } {
  const exp = parseAnyDate(role.expiryDate);
  const days = exp ? diffDays(exp, now) : null;
  if (isToVerify(role)) return { kind: 'missing', days };
  if (days === null) return { kind: 'ok', days };
  if (days < 0) return { kind: 'expired', days };
  if (days <= ROLE_EXPIRING_DAYS) return { kind: 'expiring', days };
  return { kind: 'ok', days };
}

export interface RoleForm {
  title: string;
  category: GovernanceRoleCategory;
  personName: string;
  phone: string;
  email: string;
  appointmentDate: string;
  expiryDate: string;
  notes: string;
}
export type RoleFormErrors = Partial<Record<'title' | 'personName' | 'appointmentDate' | 'expiryDate', MessageKey>>;

export function emptyRoleForm(today: string): RoleForm {
  return {
    title: '',
    category: 'consiglio_direttivo',
    personName: '',
    phone: '',
    email: '',
    appointmentDate: today,
    expiryDate: addYearsIso(today, 1),
    notes: '',
  };
}

export function roleFormFor(r: AssociationRole): RoleForm {
  return {
    title: r.roleTitle,
    category: r.category,
    personName: r.personName,
    phone: r.phone || '',
    email: r.email || '',
    appointmentDate: r.appointmentDate,
    expiryDate: r.expiryDate,
    notes: r.notes || '',
  };
}

export function validateRoleForm(f: RoleForm): RoleFormErrors {
  const e: RoleFormErrors = {};
  if (!f.title.trim()) e.title = 'governance.roleForm.titleError';
  if (!f.personName.trim()) e.personName = 'governance.roleForm.personError';
  if (!f.appointmentDate) e.appointmentDate = 'governance.roleForm.dateError';
  if (!f.expiryDate) e.expiryDate = 'governance.roleForm.dateError';
  else if (f.appointmentDate && f.expiryDate < f.appointmentDate) e.expiryDate = 'governance.roleForm.orderError';
  return e;
}

export function roleFromForm(f: RoleForm): Omit<AssociationRole, 'id'>;
export function roleFromForm(f: RoleForm, existing: AssociationRole): AssociationRole;
export function roleFromForm(f: RoleForm, existing?: AssociationRole): Omit<AssociationRole, 'id'> | AssociationRole {
  return {
    ...existing,
    roleTitle: f.title.trim(),
    category: f.category,
    personName: f.personName.trim(),
    phone: f.phone.trim(),
    email: f.email.trim(),
    appointmentDate: f.appointmentDate,
    expiryDate: f.expiryDate,
    notes: f.notes.trim(),
  };
}

/** «Annulla» dopo l'eliminazione: la carica torna al suo posto (una volta sola). */
export function restoreRole(state: AppState, role: AssociationRole, index: number): AppState {
  if (state.roles.some((r) => r.id === role.id)) return state;
  const at = Math.max(0, Math.min(index, state.roles.length));
  return { ...state, roles: [...state.roles.slice(0, at), role, ...state.roles.slice(at)] };
}

export interface AssemblyForm {
  fiscalYear: string;
  type: AssemblyMeeting['type'];
  title: string;
  scheduledDate: string;
  approvalDeadline: string;
  summary: string;
}
export type AssemblyFormErrors = Partial<
  Record<'fiscalYear' | 'title' | 'scheduledDate' | 'approvalDeadline', MessageKey>
>;

const yearOf = (s: string): number | null => (/^\d{4}$/.test(s.trim()) ? Number(s.trim()) : null);

export function emptyAssemblyForm(year: number): AssemblyForm {
  const d = approvalAssemblyDates(year);
  return {
    fiscalYear: String(year),
    type: 'ordinaria_rendiconto',
    title: approvalAssemblyTitle(year),
    scheduledDate: d.scheduledDate,
    approvalDeadline: d.approvalDeadline,
    summary: '',
  };
}

/** Cambiando l'esercizio, titolo e date seguono solo se non sono stati modificati a mano (come prima). */
export function changeAssemblyYear(f: AssemblyForm, next: string): AssemblyForm {
  const prev = yearOf(f.fiscalYear);
  const to = yearOf(next);
  if (prev === null || to === null) return { ...f, fiscalYear: next };
  const prevDates = approvalAssemblyDates(prev);
  const nextDates = approvalAssemblyDates(to);
  return {
    ...f,
    fiscalYear: next,
    title: f.title === approvalAssemblyTitle(prev) ? approvalAssemblyTitle(to) : f.title,
    scheduledDate: f.scheduledDate === prevDates.scheduledDate ? nextDates.scheduledDate : f.scheduledDate,
    approvalDeadline:
      f.approvalDeadline === prevDates.approvalDeadline ? nextDates.approvalDeadline : f.approvalDeadline,
  };
}

export function validateAssemblyForm(f: AssemblyForm): AssemblyFormErrors {
  const e: AssemblyFormErrors = {};
  if (yearOf(f.fiscalYear) === null) e.fiscalYear = 'governance.asmForm.yearError';
  if (!f.title.trim()) e.title = 'governance.asmForm.titleError';
  if (!f.scheduledDate) e.scheduledDate = 'governance.asmForm.dateError';
  if (!f.approvalDeadline) e.approvalDeadline = 'governance.asmForm.dateError';
  return e;
}

export function assemblyFromForm(f: AssemblyForm): Omit<AssemblyMeeting, 'id'> {
  return {
    fiscalYear: yearOf(f.fiscalYear) ?? 0,
    title: f.title.trim(),
    type: f.type,
    scheduledDate: f.scheduledDate,
    approvalDeadline: f.approvalDeadline,
    status: 'da_convocare',
    minutesSummary: f.summary.trim(),
  };
}

export function governanceCounts(
  roles: AssociationRole[],
  assemblies: AssemblyMeeting[],
  now: Date,
): { roles: number; attention: number; toConvene: number } {
  return {
    roles: roles.length,
    attention: roles.filter((r) => roleStatus(r, now).kind !== 'ok').length,
    toConvene: assemblies.filter((a) => a.status === 'da_convocare').length,
  };
}

/** Testo del verbale salvato su Drive (lo stesso di prima, con le date come 15/05/2027). */
export function minutesText(profile: AssociationProfile, asm: AssemblyMeeting, now: Date): string {
  return [
    `VERBALE DI ASSEMBLEA / RIUNIONE - ${profile.name.toUpperCase()}`,
    `Codice Fiscale: ${profile.fiscalCode} — Sede: ${profile.address}`,
    `====================================================================`,
    ` Oggetto: ${asm.title}`,
    ` Anno Sociale di riferimento: ${asm.fiscalYear}`,
    ` Data convocazione / svolgimento: ${formatIsoToDisplay(asm.scheduledDate)}`,
    ` Termine statutario approvazione: ${formatIsoToDisplay(asm.approvalDeadline)}`,
    ` Stato: ${asm.status === 'svolta_approvata' ? 'APPROVATA' : 'IN REDAZIONE'}`,
    `--------------------------------------------------------------------`,
    `SINTESI DELIBERAZIONI E ORDINE DEL GIORNO:`,
    asm.minutesSummary || 'Approvazione rendiconto economico-finanziario e relazione attività.',
    ``,
    `Il Presidente: ${profile.president}`,
    `Documento archiviato dal Gestionale ${profile.name} in data ${formatIsoToDisplay(todayIso(now))}.`,
  ].join('\n');
}

export function minutesFileName(asm: AssemblyMeeting): string {
  return `Verbale_${asm.fiscalYear}_${asm.title.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 40)}.txt`;
}

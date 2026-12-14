// Patch D-1 (C-2): chi compila il Modulo Google dell'evento compare da solo tra gli iscritti.
// Regola pura, usata sia dall'importazione automatica sia da "Sincronizza risposte".
// Contro i doppioni: l'id dell'iscrizione nasce dall'id della risposta (due dispositivi creano lo stesso
// iscritto), le risposte lette restano in `formResponseIds` (chi è stato ritirato non torna) e chi è già
// iscritto con lo stesso socio o lo stesso nome non viene aggiunto.
import type { AppState, EventBooking, EventItem, Member } from '../types';
import { matchMemberForRegistration } from '../utils/staff';
import { eventEnded } from '../cards/cardsRegistry';

/** Una risposta come la restituisce `fetchGoogleFormResponses`: `_responseId`, `_submittedAt` e i titoli delle domande. */
export type FormResponseRow = Record<string, string>;

export interface FormRegistration {
  childName: string;
  childFiscalCode: string;
  birthDate: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  notes: string;
}

export interface FormImportResult {
  state: AppState;
  added: EventBooking[];
  ambiguous: { bookingId: string; childName: string; candidates: Member[] }[];
}

const META = ['_responseId', '_submittedAt'];

/** Legge i campi dalla risposta cercando parole nei titoli delle domande (come la sincronizzazione di prima). */
export function parseFormResponse(row: FormResponseRow): FormRegistration {
  const consumed = new Set<string>(META);
  const pick = (keywords: string[]): string => {
    for (const [k, v] of Object.entries(row)) {
      if (consumed.has(k)) continue;
      if (keywords.some((kw) => k.toLowerCase().includes(kw))) {
        consumed.add(k);
        return (v || '').trim();
      }
    }
    return '';
  };
  const childName = pick(['nome e cognome bimbo', 'nome bimbo', 'partecipante']) || 'Partecipante Modulo';
  const childFiscalCode = pick(['codice fiscale bimbo', 'cf bimbo', 'codice fiscale']);
  const birthDate = pick(['data di nascita', 'nascita']);
  const parentName = pick(['genitore', 'tutore']);
  const parentEmail = pick(['email', 'mail']);
  const parentPhone = pick(['telefono', 'cellulare']);
  const extra: string[] = [];
  for (const [k, v] of Object.entries(row)) {
    if (consumed.has(k)) continue;
    const clean = (v || '').trim();
    if (clean && clean.toLowerCase() !== 'no' && clean.toLowerCase() !== 'nessuna') extra.push(`${k}: ${clean}`);
  }
  return { childName, childFiscalCode, birthDate, parentName, parentEmail, parentPhone, notes: extra.join(' | ') };
}

/** Id dell'iscrizione nata da una risposta: uguale su ogni dispositivo. */
export function formBookingId(eventId: string, responseId: string): string {
  return `bk-form-${eventId}-${responseId}`.replace(/[^A-Za-z0-9_-]/g, '_');
}

const normName = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function importFormResponses(state: AppState, eventId: string, rows: FormResponseRow[]): FormImportResult {
  const unchanged: FormImportResult = { state, added: [], ambiguous: [] };
  const ev = state.events.find((e) => e.id === eventId);
  if (!ev || ev.status === 'annullato') return unchanged;

  const seen = [...(ev.formResponseIds || [])];
  const seenSet = new Set(seen);
  const eventBookings = state.bookings.filter((b) => b.eventId === eventId);
  const ids = new Set(state.bookings.map((b) => b.id));
  const memberIds = new Set(eventBookings.map((b) => b.memberId).filter(Boolean) as string[]);
  const names = new Set(eventBookings.map((b) => normName(b.childName)));
  const deposit = ev.depositDefault ?? Math.round(ev.memberPrice / 2);
  const added: EventBooking[] = [];
  const ambiguous: FormImportResult['ambiguous'] = [];

  for (const row of rows) {
    const rid = (row._responseId || '').trim();
    if (!rid || seenSet.has(rid)) continue;
    seenSet.add(rid);
    seen.push(rid);
    const id = formBookingId(eventId, rid);
    if (ids.has(id)) continue;

    const p = parseFormResponse(row);
    const match = matchMemberForRegistration(state.members, {
      childName: p.childName,
      childFiscalCode: p.childFiscalCode,
      birthDate: p.birthDate,
    });
    const member = match.status === 'unique' ? match.member : undefined;
    if ((member && memberIds.has(member.id)) || names.has(normName(p.childName))) continue;

    const booking: EventBooking = {
      id,
      eventId,
      eventName: ev.name,
      memberId: member?.id,
      childName: p.childName,
      parentName: p.parentName || member?.parentName || '',
      parentEmail: p.parentEmail || member?.parentEmail || '',
      parentPhone: p.parentPhone || member?.parentPhone || '',
      confirmed: true,
      depositAmount: deposit,
      balanceAmount: Math.max(0, ev.memberPrice - deposit),
      isDepositPaid: false,
      isBalancePaid: false,
      totalPrice: ev.memberPrice,
      annualCardValid: !!member?.isPaid,
      extraInsurancePaid: false,
      paymentMethod: 'Bonifico',
      notes: p.notes,
      confirmationEmailSent: false,
    };
    added.push(booking);
    ids.add(id);
    names.add(normName(p.childName));
    if (member) memberIds.add(member.id);
    if (match.status === 'ambiguous') {
      ambiguous.push({ bookingId: id, childName: p.childName, candidates: match.candidates });
    }
  }

  if (seen.length === (ev.formResponseIds || []).length && added.length === 0) return unchanged;
  return {
    state: {
      ...state,
      events: state.events.map((e) => (e.id === eventId ? { ...e, formResponseIds: seen } : e)),
      bookings: [...added, ...state.bookings],
    },
    added,
    ambiguous,
  };
}

/** Eventi da controllare: con un Modulo Google, non annullati e non ancora conclusi. */
export function formImportTargets(events: EventItem[], today: Date): EventItem[] {
  return events.filter((e) => !!e.googleFormId && e.status !== 'annullato' && !eventEnded(e, today));
}

/** Legge i moduli uno alla volta; si ferma se la sessione Google è scaduta, salta gli altri errori. */
export async function runFormImport(
  targets: EventItem[],
  fetchRows: (formId: string) => Promise<FormResponseRow[]>,
  apply: (eventId: string, rows: FormResponseRow[]) => number,
): Promise<{ eventId: string; added: number }[]> {
  const out: { eventId: string; added: number }[] = [];
  for (const ev of targets) {
    let rows: FormResponseRow[];
    try {
      rows = await fetchRows(String(ev.googleFormId));
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') break;
      continue;
    }
    const added = apply(ev.id, rows);
    if (added > 0) out.push({ eventId: ev.id, added });
  }
  return out;
}

/** Salvando un evento modificato non si perdono le risposte già lette nel frattempo (unione dei due elenchi). */
export function keepFormResponseIds(saved: EventItem | undefined, edited: EventItem): EventItem {
  const after = edited.formResponseIds || [];
  const missing = (saved?.formResponseIds || []).filter((id) => !after.includes(id));
  if (missing.length === 0) return edited;
  return { ...edited, formResponseIds: [...after, ...missing] };
}

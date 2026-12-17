// Regole della finestra di conflitto tra la copia di questo computer e quella su Google Drive (redesign D-8, SIS-04/05).
import type { AppState } from '../types';
import { countAppStateRecords } from '../utils/storage';
import { formatDateTimeIt } from '../settings/drivePage';

export interface ConflictRisk {
  /** La copia locale è stata salvata prima di quella su Drive. */
  older: boolean;
  /** La copia locale ha meno dati di quella su Drive. */
  smaller: boolean;
  localRecords: number;
  remoteRecords: number;
  /** Tenere la copia locale farebbe perdere dati: serve scrivere SOVRASCRIVI. */
  risky: boolean;
}

export function conflictRisk(local: AppState, remote: AppState | null): ConflictRisk {
  const localRecords = countAppStateRecords(local);
  const remoteRecords = countAppStateRecords(remote);
  if (!remote) return { older: false, smaller: false, localRecords, remoteRecords, risky: false };
  const older = (Date.parse(local.updatedAt || '') || 0) < (Date.parse(remote.updatedAt || '') || 0);
  const smaller = localRecords < remoteRecords;
  return { older, smaller, localRecords, remoteRecords, risky: older || smaller };
}

export const isOverwriteConfirmed = (text: string): boolean => text.trim().toUpperCase() === 'SOVRASCRIVI';

export interface VersionSummary {
  /** «15/05/2027 alle 10:30», vuoto se la data manca. */
  savedAt: string;
  author: string;
  transactions: number;
  members: number;
  events: number;
  bookings: number;
  staff: number;
  roles: number;
}

export function versionSummary(state: AppState, fallbackAuthor: string): VersionSummary {
  return {
    savedAt: formatDateTimeIt(state.updatedAt),
    author: state.updatedBy || fallbackAuthor,
    transactions: state.transactions?.length || 0,
    members: state.members?.length || 0,
    events: state.events?.length || 0,
    bookings: state.bookings?.length || 0,
    staff: state.staff?.length || 0,
    roles: state.roles?.length || 0,
  };
}

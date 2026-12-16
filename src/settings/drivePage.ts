// Impostazioni › Drive e backup (redesign 2b-13b, IMP-01…03, IMP-14): regole pure della pagina.
import type { DriveBackupEntry, DriveBackupReason } from '../types';
import type { DriveCategoryKey } from '../services/googleWorkspace';
import type { StatusTone } from '../ui/StatusBadge';
import type { MessageKey } from '../i18n';

/** Le 7 sottocartelle di «Gestionale ASD», nell'ordine dei loro numeri (01…07). */
export const DRIVE_FOLDER_KEYS: readonly DriveCategoryKey[] = [
  'anagrafica_soci',
  'contabilita_cassa',
  'eventi_iscritti',
  'verbali_governance',
  'bandi_progetti',
  'archivio_annualita',
  'backup_sistema',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** «15/05/2027 alle 14:30» nell'ora di chi guarda; stringa vuota se la data manca o non è valida. */
export function formatDateTimeIt(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} alle ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const REASON_TONE: Record<DriveBackupReason, StatusTone> = {
  daily: 'info',
  'pre-import': 'warning',
  'pre-bulk-delete': 'warning',
  'pre-archive': 'warning',
  'pre-overwrite': 'warning',
  'pre-merge': 'warning',
  'pre-login-local': 'info',
  manual: 'success',
};

export interface RestorePointRow {
  id: string;
  name: string;
  reasonKey: MessageKey;
  tone: StatusTone;
  when: string;
  version?: number;
  entry: DriveBackupEntry;
}

/** Punti di ripristino da mostrare: i più recenti prima, al massimo `limit` (come prima, 20). */
export function restorePointRows(entries: readonly DriveBackupEntry[], limit = 20): RestorePointRow[] {
  const time = (e: DriveBackupEntry) => Date.parse(e.modifiedTime || e.createdTime || '') || 0;
  return [...entries]
    .sort((a, b) => time(b) - time(a))
    .slice(0, limit)
    .map((entry) => {
      const reason: DriveBackupReason = entry.reason && entry.reason in REASON_TONE ? entry.reason : 'manual';
      return {
        id: entry.id,
        name: entry.name,
        reasonKey: `settings.drive.reason.${reason}` as MessageKey,
        tone: REASON_TONE[reason],
        when: formatDateTimeIt(entry.modifiedTime || entry.createdTime),
        version: entry.version,
        entry,
      };
    });
}

/** Nome del file scaricato, identico a prima: Backup_<associazione>_<anno>_<data>.json. */
export function backupFileName(associationName: string, year: number, today: string): string {
  const slug =
    (associationName || 'ASD')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'ASD';
  return `Backup_${slug}_${year}_${today}.json`;
}

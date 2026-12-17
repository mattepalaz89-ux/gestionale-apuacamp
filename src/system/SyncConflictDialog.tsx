// Conflitto tra la copia di questo computer e quella su Google Drive, in parole semplici (redesign D-8, SIS-04/05).
import { useEffect, useState, type JSX } from 'react';
import { Cloud, Download, ExternalLink, HardDrive, ShieldCheck } from 'lucide-react';
import type { AppState, DriveDbCandidate } from '../types';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { StatusBadge } from '../ui/StatusBadge';
import { CONTROL_CLASS } from '../ui/Field';
import { downloadJsonBackup } from '../utils/storage';
import { todayIso } from '../utils/dates';
import { formatDateTimeIt } from '../settings/drivePage';
import { t } from '../i18n';
import { conflictRisk, isOverwriteConfirmed, versionSummary, type VersionSummary } from './syncConflict';

export interface SyncConflictDialogProps {
  isOpen: boolean;
  localState: AppState;
  remoteState: AppState | null;
  candidates?: DriveDbCandidate[];
  selectedCandidateId?: string;
  isResolving?: boolean;
  onUseRemote: () => void;
  onPushLocal: () => void;
  onSelectCandidate?: (fileId: string) => void;
}

function VersionCard({
  title,
  icon,
  summary,
  version,
}: {
  title: string;
  icon: typeof Cloud;
  summary: VersionSummary;
  version: number;
}) {
  const rows: [string, string][] = [
    [t('system.conflict.transactions'), String(summary.transactions)],
    [t('system.conflict.members'), String(summary.members)],
    [t('system.conflict.eventsBookings'), `${summary.events} / ${summary.bookings}`],
    [t('system.conflict.staffRoles'), `${summary.staff} / ${summary.roles}`],
  ];
  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <Icon icon={icon} />
          {title}
        </h3>
        <span className="text-sm text-muted-foreground">v{version}</span>
      </div>
      <p className="text-sm text-muted-foreground">
        {summary.savedAt ? t('system.conflict.savedAt', { date: summary.savedAt }) : t('system.conflict.savedUnknown')}
        <br />
        {t('system.conflict.author', { author: summary.author })}
      </p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-control border border-border bg-surface p-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-base font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function SyncConflictDialog({
  isOpen,
  localState,
  remoteState,
  candidates,
  selectedCandidateId,
  isResolving = false,
  onUseRemote,
  onPushLocal,
  onSelectCandidate,
}: SyncConflictDialogProps): JSX.Element | null {
  const [confirmText, setConfirmText] = useState('');
  useEffect(() => {
    setConfirmText('');
  }, [isOpen, remoteState]);

  if (!isOpen) return null;
  const risk = conflictRisk(localState, remoteState);
  const confirmed = isOverwriteConfirmed(confirmText);
  const showCandidates = Boolean(candidates && candidates.length > 1);

  const downloadBoth = () => {
    const today = todayIso();
    downloadJsonBackup(localState, `conflitto_versione_LOCALE_v${localState.version || 1}_${today}.json`);
    if (remoteState) {
      setTimeout(() => {
        downloadJsonBackup(remoteState, `conflitto_versione_DRIVE_v${remoteState.version || 1}_${today}.json`);
      }, 250);
    }
  };

  return (
    <Dialog
      open
      size="lg"
      title={remoteState ? t('system.conflict.title') : t('system.conflict.candidatesTitle')}
      actions={
        <>
          <Button variant="ghost" icon={Download} disabled={isResolving} onClick={downloadBoth}>
            {t('system.conflict.download')}
          </Button>
          <Button
            variant="secondary"
            icon={HardDrive}
            disabled={isResolving || (risk.risky && !confirmed)}
            onClick={onPushLocal}
          >
            {t('system.conflict.keepLocal')}
          </Button>
          <Button icon={Cloud} loading={isResolving} onClick={onUseRemote}>
            {t('system.conflict.useDrive')}
          </Button>
        </>
      }
    >
      <p className="text-muted-foreground">{t('system.conflict.intro')}</p>

      {showCandidates && candidates && (
        <section className="flex flex-col gap-2 rounded-card border border-border p-4">
          <p className="text-sm">{t('system.conflict.candidatesIntro', { count: candidates.length })}</p>
          <ul className="flex flex-col gap-2">
            {candidates.map((cand) => {
              const selected = cand.id === selectedCandidateId;
              return (
                <li
                  key={cand.id}
                  className="flex flex-col gap-2 rounded-control border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{cand.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {t('system.conflict.candidateModified', { date: formatDateTimeIt(cand.modifiedTime) || '—' })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {cand.webViewLink && (
                      <a
                        href={cand.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline"
                      >
                        <Icon icon={ExternalLink} />
                        {t('system.conflict.candidateOpen')}
                      </a>
                    )}
                    {selected ? (
                      <StatusBadge tone="success">{t('system.conflict.candidateSelected')}</StatusBadge>
                    ) : (
                      onSelectCandidate && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isResolving}
                          onClick={() => onSelectCandidate(cand.id)}
                        >
                          {t('system.conflict.candidateSelect')}
                        </Button>
                      )
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {remoteState && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <VersionCard
            title={t('system.conflict.drive')}
            icon={Cloud}
            summary={versionSummary(remoteState, t('system.conflict.drive'))}
            version={remoteState.version || 1}
          />
          <VersionCard
            title={t('system.conflict.local')}
            icon={HardDrive}
            summary={versionSummary(localState, t('system.conflict.local'))}
            version={localState.version || 1}
          />
        </div>
      )}

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <span className="mt-1">
          <Icon icon={ShieldCheck} tone="success" />
        </span>
        {t('system.conflict.safe')}
      </p>

      {remoteState && risk.risky && (
        <div
          id="conflict-overwrite-warning"
          className="flex flex-col gap-2 rounded-card border border-border bg-danger-soft p-4 text-sm"
        >
          <p className="text-base font-semibold">{t('system.conflict.riskTitle')}</p>
          {risk.older && <p>{t('system.conflict.riskOlder')}</p>}
          {risk.smaller && (
            <p>{t('system.conflict.riskSmaller', { local: risk.localRecords, remote: risk.remoteRecords })}</p>
          )}
          <p>{t('system.conflict.riskText')}</p>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="SOVRASCRIVI"
            aria-label={t('system.conflict.confirmLabel')}
            className={`${CONTROL_CLASS} max-w-xs`}
          />
        </div>
      )}
    </Dialog>
  );
}

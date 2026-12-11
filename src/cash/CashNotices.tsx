// Avvisi della Cassa (redesign 2b-2b, CAS-11, 12, 13): duplicati, esito dell'ultima operazione, fondo riallineato.
import type { JSX } from 'react';
import { AlertTriangle, Check, ExternalLink, Info, X, XCircle } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { formatCurrency, t, tPlural } from '../i18n';

export interface CashStatusMessage {
  type: 'ok' | 'err';
  text: string;
  linkUrl?: string;
  linkLabel?: string;
}

export interface CashNoticesProps {
  /** "Nome (importo)" di ogni gruppo di possibili doppi. */
  duplicateNames: string[];
  /** Movimenti in più da controllare (come nel menu "Altro"). */
  duplicateCount: number;
  onOpenDuplicates?: () => void;
  status: CashStatusMessage | null;
  onDismissStatus: () => void;
  realigned: { from: number; to: number } | null;
  onAcknowledgeRealigned: () => void;
}

const MAX_NAMES = 3;

function namesText(names: string[]): string {
  const shown = names.slice(0, MAX_NAMES).join(', ');
  const rest = names.length - MAX_NAMES;
  return rest > 0 ? t('cash.notices.duplicatesMore', { names: shown, count: rest }) : shown;
}

export function CashNotices(props: CashNoticesProps): JSX.Element | null {
  const { duplicateNames, duplicateCount, onOpenDuplicates, status, onDismissStatus, realigned } = props;
  const showDuplicates = duplicateCount > 0 && onOpenDuplicates;
  if (!showDuplicates && !status && !realigned) return null;

  return (
    <div data-testid="cash-notices" className="flex flex-col gap-3">
      {showDuplicates && (
        <div
          id="cashflow-duplicate-alert-banner"
          className="flex flex-col gap-3 rounded-card border border-border bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-1 text-warning">
              <Icon icon={AlertTriangle} tone="warning" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground">
                {tPlural('cash.notices.duplicates', duplicateCount)}
              </p>
              <p className="break-words text-sm text-foreground">
                {t('cash.notices.duplicatesText', { names: namesText(duplicateNames) })}
              </p>
            </div>
          </div>
          <Button variant="secondary" className="shrink-0 self-start sm:self-auto" onClick={onOpenDuplicates}>
            {t('cash.notices.duplicatesAction')}
          </Button>
        </div>
      )}

      {status && (
        <div
          role={status.type === 'err' ? 'alert' : 'status'}
          className={
            'flex items-start justify-between gap-3 rounded-card border border-border px-4 py-3 text-sm text-foreground ' +
            (status.type === 'err' ? 'bg-danger-soft' : 'bg-success-soft')
          }
        >
          <span className="flex min-w-0 items-start gap-2">
            <span className={status.type === 'err' ? 'mt-1 text-danger' : 'mt-1 text-success'}>
              <Icon
                icon={status.type === 'err' ? XCircle : Check}
                tone={status.type === 'err' ? 'danger' : 'success'}
              />
            </span>
            <span className="min-w-0 break-words">
              {status.text}{' '}
              {status.linkUrl && (
                <a
                  href={status.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary underline"
                >
                  {status.linkLabel || t('cash.notices.openInDrive')}
                  <Icon icon={ExternalLink} />
                </a>
              )}
            </span>
          </span>
          <IconButton icon={X} label={t('cash.notices.dismiss')} className="-my-2 shrink-0" onClick={onDismissStatus} />
        </div>
      )}

      {realigned && (
        <div className="flex flex-col gap-3 rounded-card border border-border bg-info-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex min-w-0 items-start gap-2 text-sm text-foreground">
            <span className="mt-1 text-info">
              <Icon icon={Info} tone="info" />
            </span>
            <span>
              {t('cash.notices.realigned', { from: formatCurrency(realigned.from), to: formatCurrency(realigned.to) })}
            </span>
          </p>
          <Button
            variant="secondary"
            className="shrink-0 self-start sm:self-auto"
            onClick={props.onAcknowledgeRealigned}
          >
            {t('cash.notices.realignedOk')}
          </Button>
        </div>
      )}
    </div>
  );
}

// Avvisi del sistema in cima alla pagina (redesign D-8, SIS-03, 06, 07, 08).
import type { JSX } from 'react';
import { AlertTriangle, CloudOff, Info, LogIn, X } from 'lucide-react';
import { Button, IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { t, tPlural } from '../i18n';

export interface DuplicatesSummary {
  /** Movimenti in più da controllare. */
  extra: number;
  /** «Nome importo» dei primi gruppi. */
  examples: string[];
}

export interface SystemNoticesProps {
  localDbWriteFailed: boolean;
  googleConnected: boolean;
  remoteNotice: string | null;
  onCloseRemoteNotice: () => void;
  authExpired: boolean;
  onReconnect: () => void;
  /** null quando non ci sono doppi o quando la pagina ha già il suo avviso (Cassa). */
  duplicates: DuplicatesSummary | null;
  onOpenDuplicates: () => void;
}

const ROW =
  'no-print flex flex-col gap-3 rounded-card border border-border p-4 sm:flex-row sm:items-center sm:justify-between';

export function SystemNotices(props: SystemNoticesProps): JSX.Element | null {
  const { localDbWriteFailed, googleConnected, remoteNotice, authExpired, duplicates } = props;
  if (!localDbWriteFailed && !remoteNotice && !authExpired && !duplicates) return null;

  return (
    <div className="mb-4 flex flex-col gap-3">
      {localDbWriteFailed && (
        <div id="local-db-error-banner" role="alert" className={`${ROW} bg-danger-soft`}>
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-1">
              <Icon icon={AlertTriangle} tone="danger" />
            </span>
            <p className="text-base text-foreground">
              <span className="font-semibold">{t('system.localDb.title')}</span>{' '}
              {googleConnected ? t('system.localDb.withDrive') : t('system.localDb.withoutDrive')}
            </p>
          </div>
        </div>
      )}

      {remoteNotice && (
        <div role="status" data-testid="remote-updated-notice" className={`${ROW} bg-info-soft`}>
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-1">
              <Icon icon={Info} tone="info" />
            </span>
            <p className="break-words text-base text-foreground">{remoteNotice}</p>
          </div>
          <IconButton
            icon={X}
            label={t('common.actions.close')}
            className="shrink-0 self-end sm:self-auto"
            onClick={props.onCloseRemoteNotice}
          />
        </div>
      )}

      {authExpired && (
        <div role="alert" className={`${ROW} bg-danger-soft`}>
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-1">
              <Icon icon={CloudOff} tone="danger" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground">{t('system.authExpired.title')}</p>
              <p className="text-sm text-foreground">{t('system.authExpired.text')}</p>
            </div>
          </div>
          <Button icon={LogIn} className="shrink-0 self-start sm:self-auto" onClick={props.onReconnect}>
            {t('system.authExpired.reconnect')}
          </Button>
        </div>
      )}

      {duplicates && (
        <div id="global-duplicate-alert-banner" className={`${ROW} bg-warning-soft`}>
          <div className="flex min-w-0 items-start gap-2">
            <span className="mt-1">
              <Icon icon={AlertTriangle} tone="warning" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-semibold text-foreground">
                {tPlural('system.duplicates.title', duplicates.extra)}
              </p>
              <p className="break-words text-sm text-foreground">
                {t('system.duplicates.text', { names: duplicates.examples.join(', ') })}
              </p>
            </div>
          </div>
          <Button variant="secondary" className="shrink-0 self-start sm:self-auto" onClick={props.onOpenDuplicates}>
            {t('system.duplicates.open')}
          </Button>
        </div>
      )}
    </div>
  );
}

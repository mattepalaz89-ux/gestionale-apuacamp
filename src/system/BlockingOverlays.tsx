// Finestre che bloccano tutta l'app (redesign D-8, SIS-01, 02, 13): caricamento da Drive e altra scheda aperta.
import type { JSX } from 'react';
import { LogIn, LogOut, RefreshCw } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { t } from '../i18n';

export function OtherTabOverlay({ onUseThisTab }: { onUseThisTab: () => void }): JSX.Element {
  return (
    <Dialog
      open
      id="other-tab-overlay"
      title={t('system.otherTab.title')}
      actions={<Button onClick={onUseThisTab}>{t('system.otherTab.use')}</Button>}
    >
      <p className="text-muted-foreground">{t('system.otherTab.text')}</p>
    </Dialog>
  );
}

export interface DriveLoadingOverlayProps {
  failed: boolean;
  authExpired: boolean;
  onRetry: () => void;
  onReconnect: () => void;
  onDisconnect: () => void;
}

export function DriveLoadingOverlay({
  failed,
  authExpired,
  onRetry,
  onReconnect,
  onDisconnect,
}: DriveLoadingOverlayProps): JSX.Element {
  if (!failed) {
    return (
      <Dialog open id="drive-loading-overlay" title={t('system.loading.title')}>
        <p className="text-muted-foreground">{t('system.loading.text')}</p>
        <Skeleton lines={2} />
      </Dialog>
    );
  }
  return (
    <Dialog
      open
      id="drive-loading-overlay"
      tone="danger"
      title={t('system.loading.failedTitle')}
      actions={
        <>
          <Button variant="ghost" icon={LogOut} onClick={onDisconnect}>
            {t('system.loading.disconnect')}
          </Button>
          {authExpired && (
            <Button variant="secondary" icon={LogIn} onClick={onReconnect}>
              {t('system.loading.reconnect')}
            </Button>
          )}
          <Button icon={RefreshCw} onClick={onRetry}>
            {t('system.loading.retry')}
          </Button>
        </>
      }
    >
      <p className="text-muted-foreground">{t('system.loading.failedText')}</p>
    </Dialog>
  );
}

import type { JSX } from 'react';
import { HardDrive, KeyRound, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { Button, IconButton } from '../ui/Button';
import { t } from '../i18n';
import type { DriveLiveSyncState } from './HeaderControls';

export interface AccountBoxProps {
  googleUserEmail: string | null;
  driveSyncState: DriveLiveSyncState;
  lastDriveSavedAt: string | null;
  onGoogleSignIn: (forceConsent?: boolean) => void;
  onGoogleLogout?: () => void;
  onReloadFromDrive?: () => void;
}

/** Riquadro compatto dell'account Google in fondo al menu (scelta 11): stessi id di prima. */
export function AccountBox({
  googleUserEmail,
  driveSyncState,
  lastDriveSavedAt,
  onGoogleSignIn,
  onGoogleLogout,
  onReloadFromDrive,
}: AccountBoxProps): JSX.Element {
  const busy = driveSyncState === 'loading' || driveSyncState === 'saving';
  return (
    <section
      id="sidebar-google-account-box"
      aria-label={t('nav.account.title')}
      className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3 text-sm"
    >
      {googleUserEmail ? (
        <>
          <div className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-medium text-foreground" title={googleUserEmail}>
              {googleUserEmail}
            </span>
            {onGoogleLogout && (
              <IconButton
                id="btn-sidebar-google-logout"
                icon={LogOut}
                label={t('nav.account.logout')}
                size="sm"
                onClick={onGoogleLogout}
              />
            )}
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Icon icon={HardDrive} />
            <span>
              {lastDriveSavedAt ? t('nav.account.driveSavedAt', { time: lastDriveSavedAt }) : t('nav.account.driveActive')}
            </span>
          </p>
          <div className="flex flex-wrap gap-1">
            {onReloadFromDrive && (
              <Button variant="ghost" size="sm" icon={RefreshCw} loading={busy} title={t('nav.account.syncTitle')} onClick={onReloadFromDrive}>
                {t('nav.account.sync')}
              </Button>
            )}
            <Button
              id="btn-sidebar-gmail-permissions"
              variant="ghost"
              size="sm"
              icon={KeyRound}
              title={t('nav.account.permissionsTitle')}
              onClick={() => onGoogleSignIn(true)}
            >
              {t('nav.account.permissions')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{t('nav.account.notConnected')}</p>
          <Button id="btn-sidebar-google-login" size="sm" icon={LogIn} onClick={() => onGoogleSignIn(false)}>
            {t('nav.account.connect')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('nav.account.connectHint')}</p>
        </>
      )}
    </section>
  );
}

// Finestre di scelta del sistema (redesign D-8, SIS-09..12): uscita da Google, apertura di un file, copia non riuscita.
import { useRef, type JSX } from 'react';
import { Download, FolderOpen, LogIn, LogOut } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { t } from '../i18n';

export interface LogoutDialogProps {
  open: boolean;
  /** L'ultimo salvataggio su Drive non è riuscito. */
  unsaved: boolean;
  onReconnectAndSave: () => void;
  onDownloadBackup: () => void;
  onLogout: (wipeLocalData: boolean) => void;
  onCancel: () => void;
}

export function LogoutDialog({
  open,
  unsaved,
  onReconnectAndSave,
  onDownloadBackup,
  onLogout,
  onCancel,
}: LogoutDialogProps): JSX.Element {
  const firstRef = useRef<HTMLButtonElement | null>(null);
  if (unsaved) {
    return (
      <Dialog
        open={open}
        tone="danger"
        title={t('system.logout.unsavedTitle')}
        onClose={onCancel}
        initialFocusRef={firstRef}
        actions={
          <div className="flex w-full flex-col gap-2">
            <Button ref={firstRef} icon={LogIn} onClick={onReconnectAndSave}>
              {t('system.logout.reconnectSave')}
            </Button>
            <Button variant="secondary" icon={Download} onClick={onDownloadBackup}>
              {t('system.logout.download')}
            </Button>
            <Button variant="secondary" icon={LogOut} onClick={() => onLogout(false)}>
              {t('system.logout.keepUnsaved')}
            </Button>
            <Button variant="ghost" onClick={onCancel}>
              {t('common.actions.cancel')}
            </Button>
          </div>
        }
      >
        <p className="text-muted-foreground">{t('system.logout.unsavedText')}</p>
      </Dialog>
    );
  }
  return (
    <Dialog
      open={open}
      title={t('system.logout.title')}
      onClose={onCancel}
      initialFocusRef={firstRef}
      actions={
        <div className="flex w-full flex-col gap-2">
          <Button ref={firstRef} icon={LogOut} onClick={() => onLogout(true)}>
            {t('system.logout.wipe')}
          </Button>
          <Button variant="secondary" onClick={() => onLogout(false)}>
            {t('system.logout.keep')}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            {t('common.actions.cancel')}
          </Button>
        </div>
      }
    >
      <p>{t('system.logout.text')}</p>
      <p className="text-sm text-muted-foreground">{t('system.logout.note')}</p>
    </Dialog>
  );
}

export interface LocalFileSummary {
  fileName: string;
  name?: string;
  year?: number | string;
  members: number;
  transactions: number;
}

export interface LocalFileOpenDialogProps {
  file: LocalFileSummary | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function LocalFileOpenDialog({ file, onConfirm, onCancel }: LocalFileOpenDialogProps): JSX.Element {
  const missing = t('system.localFile.missing');
  const rows: [string, string][] = file
    ? [
        [t('system.localFile.association'), file.name || missing],
        [t('system.localFile.year'), file.year ? String(file.year) : missing],
        [t('system.localFile.members'), String(file.members)],
        [t('system.localFile.transactions'), String(file.transactions)],
      ]
    : [];
  return (
    <Dialog
      open={file !== null}
      title={t('system.localFile.title', { name: file?.fileName ?? '' })}
      onClose={onCancel}
      actions={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('common.actions.cancel')}
          </Button>
          <Button icon={FolderOpen} onClick={onConfirm}>
            {t('system.localFile.confirm')}
          </Button>
        </>
      }
    >
      <p className="text-muted-foreground">{t('system.localFile.text')}</p>
      <dl className="grid grid-cols-2 gap-2 rounded-card border border-border bg-surface-muted p-4 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

export interface BackupFailureDialogProps {
  /** Nome dell'operazione rimandata; null = finestra chiusa. */
  actionLabel: string | null;
  onDownload: () => void;
  onProceed: () => void;
  onCancel: () => void;
}

export function BackupFailureDialog({
  actionLabel,
  onDownload,
  onProceed,
  onCancel,
}: BackupFailureDialogProps): JSX.Element {
  return (
    <Dialog
      open={actionLabel !== null}
      tone="danger"
      title={t('system.backupFailed.title')}
      onClose={onCancel}
      actions={
        <div className="flex w-full flex-col gap-2">
          <Button icon={Download} onClick={onDownload}>
            {t('system.backupFailed.download')}
          </Button>
          <Button variant="danger" onClick={onProceed}>
            {t('system.backupFailed.proceed')}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            {t('common.actions.cancel')}
          </Button>
        </div>
      }
    >
      <p className="text-muted-foreground">{t('system.backupFailed.text', { action: actionLabel ?? '' })}</p>
    </Dialog>
  );
}

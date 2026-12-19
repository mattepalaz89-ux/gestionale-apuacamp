// Impostazioni › Drive e backup (redesign 2b-13b, IMP-01…03, IMP-14): Google Drive, punti di ripristino,
// copia e file sul computer. Prende il posto della parte «drive» di BackupView. I messaggi sono avvisi
// in basso (prima: un riquadro in pagina); il ripristino è subito, con «Annulla» (lo mostra App).
// Pacchetto E-1: in vista solo lo stato e le azioni di tutti i giorni; cartelle, elenco dei punti e file
// del computer stanno in sezioni che si aprono, con la spiegazione di cosa fa «Ripristina».
import { useCallback, useEffect, useState, type JSX } from 'react';
import { Download, ExternalLink, FolderOpen, FolderTree, LogOut, RefreshCw, RotateCcw, Save } from 'lucide-react';
import type { AssociationProfile, DriveBackupEntry } from '../types';
import { type AppState, downloadJsonBackup } from '../utils/storage';
import { todayIso } from '../utils/dates';
import {
  DRIVE_CATEGORY_FOLDERS,
  DRIVE_ROOT_FOLDER_NAME,
  type DriveCategoryKey,
  type DriveFileItem,
  createDriveBackupSnapshot,
  ensureGestionaleDriveStructure,
  listDriveBackups,
  loadDriveBackupById,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { Button, IconButton } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Disclosure } from '../ui/Disclosure';
import { StatusBadge } from '../ui/StatusBadge';
import { useToast } from '../ui/Toast';
import { t, tPlural, type MessageKey } from '../i18n';
import { DRIVE_FOLDER_KEYS, backupFileName, restorePointRows, type RestorePointRow } from './drivePage';

const CARD_CLASS = 'flex flex-col gap-4 rounded-card border border-border bg-surface p-4';
const LINK_CLASS =
  'inline-flex min-h-11 items-center gap-2 rounded-control border border-border-strong px-4 text-base font-semibold';
const SMALL_LINK_CLASS = 'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline';

const openInNewTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

export interface DriveSectionProps {
  state: AppState;
  googleUserEmail: string | null;
  onGoogleSignIn(): void;
  onGoogleLogout(): void;
  onReloadFromDrive(): void;
  /** Applica la modifica al profilo più recente (due persone sullo stesso account). */
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  /** Sostituisce i dati con quelli del punto (dopo la copia automatica) e mostra «Annulla». */
  onRestore(restored: AppState, when: string): void;
  localFileName: string | null;
  lastLocalSavedAt: string | null;
  onConnectLocalFile(): void;
  onSaveLocalFile(): void;
}

type ListStatus = 'idle' | 'loading' | 'error';

export function DriveSection(props: DriveSectionProps): JSX.Element {
  const { state, googleUserEmail } = props;
  const toast = useToast();
  const [points, setPoints] = useState<DriveBackupEntry[]>([]);
  const [listStatus, setListStatus] = useState<ListStatus>('idle');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [folders, setFolders] = useState<Partial<Record<DriveCategoryKey, DriveFileItem>>>({});
  const [foldersOpen, setFoldersOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!googleUserEmail) {
      setPoints([]);
      return;
    }
    setListStatus('loading');
    try {
      setPoints(await listDriveBackups());
      setListStatus('idle');
    } catch {
      setListStatus('error');
    }
  }, [googleUserEmail]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createPoint = async () => {
    setCreating(true);
    try {
      const entry = await createDriveBackupSnapshot(state, 'manual');
      toast.show({
        message: t('settings.drive.pointCreated'),
        tone: 'success',
        action: entry.webViewLink
          ? { label: t('settings.drive.openOnDrive'), onSelect: () => openInNewTab(entry.webViewLink!) }
          : undefined,
      });
      await refresh();
    } catch {
      toast.show({ message: t('settings.drive.pointError'), tone: 'danger' });
    } finally {
      setCreating(false);
    }
  };

  const downloadPoint = async (row: RestorePointRow) => {
    setBusyId(row.id);
    try {
      downloadJsonBackup(await loadDriveBackupById(row.id), row.name);
    } catch {
      toast.show({ message: t('settings.drive.downloadError'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  const restorePoint = async (row: RestorePointRow) => {
    setBusyId(row.id);
    try {
      const restored = await loadDriveBackupById(row.id);
      props.onRestore(restored, row.when);
    } catch {
      toast.show({ message: t('settings.drive.restoreError'), tone: 'danger' });
    } finally {
      setBusyId(null);
    }
  };

  const prepareFolders = async () => {
    setPreparing(true);
    try {
      const res = await ensureGestionaleDriveStructure();
      setFolders(res.subfolders || {});
      setFoldersOpen(true);
      const root = res.rootFolder;
      if (root?.id) {
        props.onChangeProfile('Cartella Google Drive', (p) => ({
          ...p,
          driveRootFolderId: root.id,
          driveRootFolderUrl: root.webViewLink,
        }));
      }
      toast.show({
        message: t('settings.drive.foldersReady'),
        tone: 'success',
        action: root?.webViewLink
          ? { label: t('settings.drive.openOnDrive'), onSelect: () => openInNewTab(root.webViewLink!) }
          : undefined,
      });
    } catch {
      toast.show({ message: t('settings.drive.foldersError'), tone: 'danger' });
    } finally {
      setPreparing(false);
    }
  };

  const rows = restorePointRows(points);
  const rootUrl = state.profile.driveRootFolderUrl;
  const latest = rows[0];

  const foldersButton = (
    <Button
      id="btn-drive-folders"
      variant="secondary"
      icon={FolderTree}
      loading={preparing}
      onClick={() => void prepareFolders()}
    >
      {rootUrl ? t('settings.drive.foldersAgain') : t('settings.drive.folders')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6" data-testid="drive-section">
      <section className={CARD_CLASS} aria-labelledby="drive-google-title" data-testid="drive-google">
        <h2 id="drive-google-title" className="text-lg font-semibold">
          {t('settings.drive.googleTitle')}
        </h2>
        {!googleUserEmail ? (
          <>
            <p className="text-base">{t('settings.drive.googleIntro')}</p>
            <div>
              <GoogleSignInButton onClick={props.onGoogleSignIn} label={t('settings.drive.connect')} />
            </div>
          </>
        ) : (
          <>
            <div>
              <StatusBadge tone="success">{t('settings.drive.connectedAs', { email: googleUserEmail })}</StatusBadge>
            </div>
            <p className="text-base">{t('settings.drive.autoSave')}</p>
            <div className="flex flex-wrap gap-2">
              {rootUrl ? (
                <a id="link-drive-root" href={rootUrl} target="_blank" rel="noreferrer" className={LINK_CLASS}>
                  <Icon icon={ExternalLink} />
                  {t('settings.drive.openRoot', { name: DRIVE_ROOT_FOLDER_NAME })}
                </a>
              ) : (
                foldersButton
              )}
              <Button id="btn-drive-reload" variant="secondary" icon={RefreshCw} onClick={props.onReloadFromDrive}>
                {t('settings.drive.reload')}
              </Button>
              <Button id="btn-drive-logout" variant="ghost" icon={LogOut} onClick={props.onGoogleLogout}>
                {t('settings.drive.logout')}
              </Button>
            </div>
          </>
        )}
        <Disclosure
          id="btn-drive-folders-toggle"
          title={t('settings.drive.foldersTitle')}
          open={foldersOpen}
          onOpenChange={setFoldersOpen}
        >
          <p className="text-sm text-muted-foreground">
            {t('settings.drive.foldersIntro', { name: DRIVE_ROOT_FOLDER_NAME })}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2" data-testid="drive-folders">
            {DRIVE_FOLDER_KEYS.map((key) => {
              const name = DRIVE_CATEGORY_FOLDERS[key].folderName;
              const link = folders[key]?.webViewLink;
              return (
                <li key={key} className="flex items-start gap-2 rounded-control bg-surface-muted p-3">
                  <Icon icon={FolderOpen} className="mt-1 shrink-0" />
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="break-words font-mono text-sm font-medium">{name}</span>
                    <span className="text-sm text-muted-foreground">
                      {t(`settings.drive.folder.${key}` as MessageKey)}
                    </span>
                    {link && (
                      <a
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                        className={SMALL_LINK_CLASS}
                        aria-label={t('settings.drive.openFolderLabel', { name })}
                      >
                        {t('settings.drive.openFolder')}
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {googleUserEmail && rootUrl && <div>{foldersButton}</div>}
        </Disclosure>
      </section>

      <section className={CARD_CLASS} aria-labelledby="drive-points-title" data-testid="drive-restore-points">
        <h2 id="drive-points-title" className="text-lg font-semibold">
          {t('settings.drive.pointsTitle')}
        </h2>
        <p className="text-base">{t('settings.drive.pointsIntro')}</p>
        {!googleUserEmail ? (
          <p className="text-base">{t('settings.drive.pointsNeedLogin')}</p>
        ) : (
          <>
            <p className="text-base" role="status" data-testid="drive-latest-point">
              {latest
                ? t('settings.drive.latestPoint', { when: latest.when || latest.name, reason: t(latest.reasonKey) })
                : listStatus === 'loading'
                  ? t('settings.drive.pointsLoading')
                  : listStatus === 'error'
                    ? t('settings.drive.pointsListError')
                    : t('settings.drive.pointsEmpty')}
            </p>
            <div>
              <Button id="btn-drive-create-point" icon={Save} loading={creating} onClick={() => void createPoint()}>
                {t('settings.drive.createPoint')}
              </Button>
            </div>
          </>
        )}
        <Disclosure
          id="btn-drive-points-toggle"
          title={t('settings.drive.pointsListTitle')}
          hint={googleUserEmail && rows.length > 0 ? tPlural('settings.drive.pointsCount', rows.length) : undefined}
        >
          <ul className="flex flex-col gap-2 rounded-control bg-surface-muted p-3 text-sm">
            <li>{t('settings.drive.howRestore')}</li>
            <li>{t('settings.drive.howUndo')}</li>
            <li>{t('settings.drive.howDownload')}</li>
          </ul>
          {googleUserEmail && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">{t('settings.drive.pointsShown')}</span>
                <IconButton
                  id="btn-drive-refresh-points"
                  icon={RefreshCw}
                  label={t('settings.drive.refreshPoints')}
                  variant="secondary"
                  disabled={listStatus === 'loading'}
                  onClick={() => void refresh()}
                />
              </div>
              {listStatus === 'error' && rows.length > 0 && (
                <p className="text-base">{t('settings.drive.pointsListError')}</p>
              )}
              {rows.length > 0 && (
                <ul className="flex flex-col divide-y divide-border" data-testid="restore-points">
                  {rows.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone={row.tone}>{t(row.reasonKey)}</StatusBadge>
                          {row.version !== undefined && (
                            <span className="text-sm text-muted-foreground">
                              {t('settings.drive.pointVersion', { version: row.version })}
                            </span>
                          )}
                        </div>
                        <span className="text-base font-medium">{row.when || row.name}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="ghost"
                          icon={Download}
                          disabled={busyId !== null}
                          aria-label={t('settings.drive.downloadLabel', { when: row.when || row.name })}
                          onClick={() => void downloadPoint(row)}
                        >
                          {t('settings.drive.download')}
                        </Button>
                        <Button
                          variant="secondary"
                          icon={RotateCcw}
                          loading={busyId === row.id}
                          disabled={busyId !== null}
                          aria-label={t('settings.drive.restoreLabel', { when: row.when || row.name })}
                          onClick={() => void restorePoint(row)}
                        >
                          {t('settings.drive.restore')}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Disclosure>
      </section>

      <section className={CARD_CLASS} aria-labelledby="drive-computer-title" data-testid="drive-computer">
        <h2 id="drive-computer-title" className="text-lg font-semibold">
          {t('settings.drive.computerTitle')}
        </h2>
        <p className="text-base">
          {t('settings.drive.computerIntro', {
            members: state.members.length,
            transactions: state.transactions.length,
            grants: state.grants.length,
            archived: state.archivedYears.length,
          })}
        </p>
        <div>
          <Button
            id="btn-backup-download"
            variant="secondary"
            icon={Download}
            onClick={() =>
              downloadJsonBackup(state, backupFileName(state.profile.name, state.profile.activeYear, todayIso()))
            }
          >
            {t('settings.drive.downloadCopy')}
          </Button>
        </div>
        <Disclosure
          id="btn-drive-local-toggle"
          title={t('settings.drive.localTitle')}
          defaultOpen={Boolean(props.localFileName)}
        >
          <p className="text-sm text-muted-foreground">{t('settings.drive.localIntro')}</p>
          <div>
            {props.localFileName ? (
              <StatusBadge tone="success">
                {props.lastLocalSavedAt
                  ? t('settings.drive.localSavedAt', { name: props.localFileName, time: props.lastLocalSavedAt })
                  : t('settings.drive.localLinked', { name: props.localFileName })}
              </StatusBadge>
            ) : (
              <StatusBadge tone="neutral">{t('settings.drive.localNone')}</StatusBadge>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              id="btn-backup-connect-local-file"
              variant="secondary"
              icon={FolderOpen}
              onClick={props.onConnectLocalFile}
            >
              {t('settings.drive.localOpen')}
            </Button>
            <Button id="btn-backup-save-local-file" variant="secondary" icon={Save} onClick={props.onSaveLocalFile}>
              {t('settings.drive.localSave')}
            </Button>
          </div>
        </Disclosure>
      </section>
    </div>
  );
}

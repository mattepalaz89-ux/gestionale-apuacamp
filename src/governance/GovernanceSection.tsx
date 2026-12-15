// Pagina Associazione › Assemblee e cariche (redesign 2b-10): cariche e responsabili, assemblee con stato e
// verbale su Drive, documenti della cartella «Verbali». Prende il posto di GovernanceView.
import { useEffect, useRef, useState, type ChangeEvent, type JSX } from 'react';
import { CalendarPlus, FolderOpen, HardDrive, RefreshCw, Upload, UserPlus } from 'lucide-react';
import type { AssemblyMeeting, AssociationProfile, AssociationRole } from '../types';
import {
  deleteDriveFile,
  DRIVE_CATEGORY_FOLDERS,
  DRIVE_ROOT_FOLDER_NAME,
  getOrCreateDriveCategoryFolder,
  listDriveFiles,
  uploadFileToDrive,
  type DriveFileItem,
} from '../services/googleWorkspace';
import { t, tPlural } from '../i18n';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Icon } from '../ui/Icon';
import { MoreMenu } from '../ui/MoreMenu';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { currentYear, todayIso } from '../utils/dates';
import { AssemblyFormPanel, RoleFormPanel } from './GovernanceForms';
import { AssembliesList, DriveDocsList, RolesList } from './GovernanceLists';
import {
  assemblyFromForm,
  emptyAssemblyForm,
  emptyRoleForm,
  governanceCounts,
  minutesFileName,
  minutesText,
  roleFormFor,
  roleFromForm,
} from './governancePage';

/** Ultime richieste dalla ricerca già eseguite: se la pagina si rimonta, non si riaprono. */
const lastRequests = { assembly: 0, role: 0 };

export const MINUTES_FOLDER = `${DRIVE_ROOT_FOLDER_NAME} / ${DRIVE_CATEGORY_FOLDERS.verbali_governance.folderName}`;

export interface GovernanceSectionProps {
  roles: AssociationRole[];
  assemblies: AssemblyMeeting[];
  profile: AssociationProfile;
  googleUserEmail: string | null;
  onGoogleSignIn(): Promise<void> | void;
  onAddRole(role: Omit<AssociationRole, 'id'>): void;
  onUpdateRole(role: AssociationRole): void;
  onDeleteRole(id: string): void;
  /** «Annulla» dopo l'eliminazione: rimette la carica al suo posto. */
  onRestoreRole(role: AssociationRole, index: number): void;
  onAddAssembly(asm: Omit<AssemblyMeeting, 'id'>): void;
  onUpdateAssembly(asm: AssemblyMeeting): void;
  assemblyRequest?: number | null;
  roleRequest?: number | null;
  /** Solo per le prove. */
  now?: Date;
}

type Panel = { kind: 'role'; role: AssociationRole | null } | { kind: 'assembly' };

function useRequest(seq: number | null | undefined, key: keyof typeof lastRequests, open: () => void) {
  useEffect(() => {
    if (!seq || seq <= lastRequests[key]) return;
    lastRequests[key] = seq;
    open();
    // La richiesta va eseguita una volta per numero: `open` cambia a ogni disegno.
  }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
}

const errorText = (err: unknown) => (err instanceof Error && err.message) || t('governance.drive.error');

export function GovernanceSection(props: GovernanceSectionProps): JSX.Element {
  const { roles, assemblies, profile, googleUserEmail } = props;
  const toast = useToast();
  const now = props.now ?? new Date();
  const year = profile.activeYear || currentYear(now);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [folder, setFolder] = useState<DriveFileItem | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<DriveFileItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<AssemblyMeeting | null>(null);
  // Dopo un caricamento su Drive l'assemblea si aggiorna sui dati più recenti, non su quelli di quando è partito.
  const assembliesRef = useRef(assemblies);
  assembliesRef.current = assemblies;

  const counts = governanceCounts(roles, assemblies, now);

  const openAssembly = () => setPanel({ kind: 'assembly' });
  const openNewRole = () => setPanel({ kind: 'role', role: null });
  useRequest(props.assemblyRequest, 'assembly', openAssembly);
  useRequest(props.roleRequest, 'role', openNewRole);

  const loadFolder = async (): Promise<DriveFileItem> => {
    const { categoryFolder } = await getOrCreateDriveCategoryFolder('verbali_governance');
    setFolder(categoryFolder);
    const list = await listDriveFiles(`'${categoryFolder.id}' in parents and trashed = false`);
    setFiles(list);
    return categoryFolder;
  };

  const sync = async () => {
    if (!googleUserEmail) return;
    setBusy(true);
    try {
      await loadFolder();
    } catch (err) {
      toast.show({ message: errorText(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (googleUserEmail) void sync();
    else {
      setFolder(null);
      setFiles([]);
    }
    // Si rilegge la cartella solo quando cambia l'account.
  }, [googleUserEmail]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Carica su Drive e, se c'è un'assemblea, la collega al file e la segna svolta (come prima). */
  const upload = async (
    name: string,
    content: string | Blob,
    mimeType: string,
    asm: AssemblyMeeting | null,
    message: (fileName: string) => string,
  ) => {
    if (!googleUserEmail) {
      toast.show({ message: t('governance.drive.needGoogle'), tone: 'danger' });
      return;
    }
    setBusy(true);
    try {
      const target = folder ?? (await getOrCreateDriveCategoryFolder('verbali_governance')).categoryFolder;
      const uploaded = await uploadFileToDrive({ name, content, mimeType, folderId: target.id });
      if (asm) {
        const current = assembliesRef.current.find((a) => a.id === asm.id) ?? asm;
        props.onUpdateAssembly({
          ...current,
          status: 'svolta_approvata',
          driveFileId: uploaded.id,
          driveFileName: uploaded.name,
          driveFileUrl: uploaded.webViewLink,
        });
      }
      toast.show({ message: message(uploaded.name), tone: 'success' });
      await loadFolder().catch(() => undefined);
    } catch (err) {
      toast.show({ message: errorText(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const saveMinutes = (asm: AssemblyMeeting) =>
    upload(minutesFileName(asm), minutesText(profile, asm, now), 'text/plain', asm, (name) =>
      t('governance.assemblies.minutesSaved', { name }),
    );

  const pickFile = (asm: AssemblyMeeting | null) => {
    if (!googleUserEmail) {
      toast.show({ message: t('governance.drive.needGoogle'), tone: 'danger' });
      return;
    }
    uploadTarget.current = asm;
    fileInputRef.current?.click();
  };

  const onFileChosen = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void upload(file.name, file, file.type || 'application/octet-stream', uploadTarget.current, (name) =>
      t('governance.docs.uploaded', { name }),
    );
  };

  const confirmDelete = async () => {
    const file = toDelete;
    setToDelete(null);
    if (!file) return;
    setBusy(true);
    try {
      await deleteDriveFile(file.id);
      toast.show({ message: t('governance.docs.deleted', { name: file.name }), tone: 'success' });
      await loadFolder().catch(() => undefined);
    } catch (err) {
      toast.show({ message: errorText(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const deleteRole = (role: AssociationRole) => {
    const index = roles.findIndex((r) => r.id === role.id);
    props.onDeleteRole(role.id);
    toast.show({
      message: t('governance.toast.roleDeleted', { title: role.roleTitle }),
      tone: 'success',
      undo: () => props.onRestoreRole(role, index),
    });
  };

  const panelTitle = !panel
    ? ''
    : panel.kind === 'assembly'
      ? t('governance.asmForm.title')
      : panel.role
        ? t('governance.roleForm.editTitle', { title: panel.role.roleTitle })
        : t('governance.roleForm.newTitle');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums" data-testid="governance-summary">
          {[
            tPlural('governance.summary.roles', counts.roles),
            tPlural('governance.summary.attention', counts.attention),
            tPlural('governance.summary.toConvene', counts.toConvene),
          ].join(' · ')}
        </p>
        <div data-testid="governance-header" className="flex flex-wrap items-center gap-2">
          <Button id="btn-governance-new-assembly" icon={CalendarPlus} onClick={openAssembly}>
            {t('governance.header.assembly')}
          </Button>
          <Button id="btn-governance-new-role" variant="secondary" icon={UserPlus} onClick={openNewRole}>
            {t('governance.header.role')}
          </Button>
          <MoreMenu
            items={[
              {
                id: 'folder',
                domId: 'btn-governance-open-folder',
                label: t('governance.more.folder'),
                icon: FolderOpen,
                disabled: !folder?.webViewLink,
                onSelect: () => {
                  if (folder?.webViewLink) window.open(folder.webViewLink, '_blank', 'noopener');
                },
              },
              {
                id: 'upload',
                domId: 'btn-governance-upload',
                label: t('governance.more.upload'),
                icon: Upload,
                disabled: !googleUserEmail || busy,
                onSelect: () => pickFile(null),
              },
              {
                id: 'refresh',
                domId: 'btn-governance-refresh',
                label: t('governance.more.refresh'),
                icon: RefreshCw,
                disabled: !googleUserEmail || busy,
                onSelect: () => void sync(),
              },
            ]}
          />
        </div>
      </div>

      {!googleUserEmail && (
        <div
          data-testid="governance-drive-off"
          className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface-muted p-4 text-sm"
        >
          <Icon icon={HardDrive} />
          <p className="min-w-0 flex-1">{t('governance.drive.notConnected', { folder: MINUTES_FOLDER })}</p>
          <Button variant="secondary" onClick={() => void props.onGoogleSignIn()}>
            {t('governance.drive.connect')}
          </Button>
        </div>
      )}

      <RolesList roles={roles} now={now} onEdit={(role) => setPanel({ kind: 'role', role })} onDelete={deleteRole} />

      <AssembliesList
        assemblies={assemblies}
        busy={busy}
        onStatus={(asm, status) => props.onUpdateAssembly({ ...asm, status })}
        onSaveMinutes={(asm) => void saveMinutes(asm)}
        onUploadMinutes={(asm) => pickFile(asm)}
      />

      {googleUserEmail && <DriveDocsList files={files} folder={MINUTES_FOLDER} busy={busy} onDelete={setToDelete} />}

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,.odt,.jpg,.jpeg,.png"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="governance-file-input"
        onChange={onFileChosen}
      />

      <SidePanel open={panel !== null} title={panelTitle} onClose={() => setPanel(null)}>
        {panel?.kind === 'role' && (
          <RoleFormPanel
            key={panel.role?.id ?? 'new'}
            initial={panel.role ? roleFormFor(panel.role) : emptyRoleForm(todayIso(now))}
            onSubmit={(form) => {
              if (panel.role) props.onUpdateRole(roleFromForm(form, panel.role));
              else props.onAddRole(roleFromForm(form));
              setPanel(null);
              toast.show({
                message: t(panel.role ? 'governance.toast.roleSaved' : 'governance.toast.roleAdded', {
                  title: form.title.trim(),
                }),
                tone: 'success',
              });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
        {panel?.kind === 'assembly' && (
          <AssemblyFormPanel
            initial={emptyAssemblyForm(year)}
            onSubmit={(form) => {
              props.onAddAssembly(assemblyFromForm(form));
              setPanel(null);
              toast.show({ message: t('governance.toast.asmAdded'), tone: 'success' });
            }}
            onCancel={() => setPanel(null)}
          />
        )}
      </SidePanel>

      <ConfirmDialog
        open={toDelete !== null}
        title={toDelete ? t('governance.docs.confirmTitle', { name: toDelete.name }) : ''}
        description={t('governance.docs.confirmText')}
        confirmLabel={t('governance.docs.confirm')}
        tone="danger"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}

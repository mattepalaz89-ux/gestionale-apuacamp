import { useEffect, useId, useRef, type JSX, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  FolderOpen,
  HardDrive,
  Redo2,
  RefreshCw,
  Save,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { Icon, type IconTone } from '../ui/Icon';
import { Button, IconButton } from '../ui/Button';
import { t } from '../i18n';

export type DriveLiveSyncState = 'idle' | 'loading' | 'saving' | 'saved' | 'error';

export interface HeaderControlsProps {
  activeYear: number;
  /** Anni proposti nel menu (buildYearOptions). */
  yearOptions: number[];
  onChangeActiveYear: (year: number) => void;
  onOpenYearArchive: () => void;
  /** Aperto/chiuso deciso da fuori: la ricerca "Cambia anno" lo apre. */
  yearPickerOpen: boolean;
  onYearPickerOpenChange: (open: boolean) => void;
  googleUserEmail: string | null;
  driveSyncState: DriveLiveSyncState;
  lastDriveSavedAt: string | null;
  onReloadFromDrive?: () => void;
  onOpenDriveSettings: () => void;
  localFileName?: string | null;
  lastLocalSavedAt?: string | null;
  onConnectLocalFile?: () => void;
  onSaveLocalFile?: () => void;
  canUndo: boolean;
  lastUndoLabel: string | null;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
}

const YEAR_OPTION_BASE = 'min-h-9 rounded-control border text-sm font-semibold tabular-nums transition-colors';
const YEAR_OPTION_ACTIVE = 'bg-primary text-on-primary border-primary';
const YEAR_OPTION_IDLE = 'bg-surface text-foreground border-border-strong hover:bg-primary-soft';

function driveStatus(state: DriveLiveSyncState, savedAt: string | null): { icon: LucideIcon; tone: IconTone; text: string; spin: boolean } {
  if (state === 'loading') return { icon: RefreshCw, tone: 'inherit', text: t('nav.header.driveLoading'), spin: true };
  if (state === 'saving') return { icon: RefreshCw, tone: 'inherit', text: t('nav.header.driveSaving'), spin: true };
  if (state === 'error') return { icon: AlertTriangle, tone: 'danger', text: t('nav.header.driveError'), spin: false };
  return {
    icon: CheckCircle2,
    tone: 'success',
    text: savedAt ? t('nav.header.driveSavedAt', { time: savedAt }) : t('nav.header.driveLive'),
    spin: false,
  };
}

/** Anno attivo, stato del salvataggio, file sul PC, Annulla/Ripeti (stessi id dell'intestazione di prima). */
export function HeaderControls(p: HeaderControlsProps): JSX.Element {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Aperto da fuori (ricerca, «Cambia l'anno» in Dati associazione): il fuoco va sull'anno attivo,
  // così Esc chiude il menu e la tastiera parte da lì.
  useEffect(() => {
    if (!p.yearPickerOpen) return;
    const wrapper = wrapperRef.current;
    if (!wrapper || wrapper.contains(document.activeElement)) return;
    wrapper.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }, [p.yearPickerOpen]);

  const closeYearMenu = (returnFocus: boolean) => {
    p.onYearPickerOpenChange(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  const onYearMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeYearMenu(true);
    }
  };

  const status = driveStatus(p.driveSyncState, p.lastDriveSavedAt);
  const localTitle = p.localFileName
    ? p.lastLocalSavedAt
      ? t('nav.header.localFileSavedTitle', { name: p.localFileName, time: p.lastLocalSavedAt })
      : t('nav.header.localFileLinkedTitle', { name: p.localFileName })
    : t('nav.header.localFileTitle');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div ref={wrapperRef} className="relative" onKeyDown={onYearMenuKeyDown}>
        <button
          ref={triggerRef}
          id="btn-header-year-picker"
          type="button"
          aria-haspopup="true"
          aria-expanded={p.yearPickerOpen}
          aria-controls={p.yearPickerOpen ? menuId : undefined}
          aria-label={t('nav.header.yearLabel', { year: p.activeYear })}
          title={t('nav.header.yearTitle')}
          onClick={() => p.onYearPickerOpenChange(!p.yearPickerOpen)}
          className="inline-flex min-h-9 items-center gap-2 rounded-control border border-border-strong bg-surface px-3 text-sm font-semibold tabular-nums text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Icon icon={Calendar} className="text-primary" />
          <span>{p.activeYear}</span>
          <Icon icon={ChevronDown} />
        </button>

        {p.yearPickerOpen && (
          <>
            <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => closeYearMenu(false)} />
            <div
              id={menuId}
              role="group"
              aria-label={t('nav.header.yearMenuTitle')}
              className="absolute left-0 top-full z-40 mt-2 flex w-64 flex-col gap-3 rounded-card border border-border bg-surface p-3 shadow-lg"
            >
              <p className="text-xs font-semibold text-muted-foreground">{t('nav.header.yearMenuTitle')}</p>
              <div className="grid grid-cols-4 gap-1">
                {p.yearOptions.map((yr) => (
                  <button
                    key={yr}
                    id={`btn-header-select-year-${yr}`}
                    type="button"
                    aria-pressed={yr === p.activeYear}
                    onClick={() => {
                      p.onChangeActiveYear(yr);
                      closeYearMenu(true);
                    }}
                    className={`${YEAR_OPTION_BASE} ${yr === p.activeYear ? YEAR_OPTION_ACTIVE : YEAR_OPTION_IDLE}`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  closeYearMenu(false);
                  p.onOpenYearArchive();
                }}
              >
                {t('nav.header.yearArchive')}
              </Button>
            </div>
          </>
        )}
      </div>

      {p.googleUserEmail ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={p.onOpenDriveSettings}
            title={t('nav.header.driveTitle')}
            className="inline-flex min-h-9 items-center gap-2 rounded-control px-3 text-sm text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Icon icon={status.icon} tone={status.tone} className={status.spin ? 'animate-spin' : undefined} />
            <span>{status.text}</span>
          </button>
          {p.onReloadFromDrive && (
            <IconButton icon={RefreshCw} label={t('nav.header.driveReload')} size="sm" onClick={p.onReloadFromDrive} />
          )}
        </div>
      ) : (
        <Button variant="ghost" size="sm" icon={HardDrive} title={t('nav.header.driveConnectTitle')} onClick={p.onOpenDriveSettings}>
          {t('nav.header.driveLive')}
        </Button>
      )}

      {p.onConnectLocalFile && (
        <div className="flex items-center gap-1">
          <Button id="btn-header-connect-local-file" variant="ghost" size="sm" icon={FolderOpen} title={localTitle} onClick={p.onConnectLocalFile}>
            <span className="max-w-32 truncate">{p.localFileName || t('nav.header.localFile')}</span>
          </Button>
          {p.onSaveLocalFile && (
            <IconButton id="btn-header-save-local-file" icon={Save} label={t('nav.header.localFileSave')} size="sm" onClick={p.onSaveLocalFile} />
          )}
        </div>
      )}

      <div className="flex items-center gap-1">
        <Button
          id="btn-header-undo"
          variant="secondary"
          size="sm"
          icon={Undo2}
          disabled={!p.canUndo}
          aria-label={t('nav.header.undoLabel')}
          title={
            p.canUndo && p.lastUndoLabel
              ? t('nav.header.undoTitle', { label: p.lastUndoLabel })
              : t('nav.header.undoNone')
          }
          onClick={p.onUndo}
        >
          {t('nav.header.undo')}
        </Button>
        <IconButton
          id="btn-header-redo"
          icon={Redo2}
          label={t('nav.header.redoLabel')}
          title={t('nav.header.redoTitle')}
          variant="secondary"
          size="sm"
          disabled={!p.canRedo}
          onClick={p.onRedo}
        />
      </div>
    </div>
  );
}

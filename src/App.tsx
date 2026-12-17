import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { AlertTriangle } from 'lucide-react';
import { AppShell } from './navigation/AppShell';
import { HeaderControls, type DriveLiveSyncState } from './navigation/HeaderControls';
import { AccountBox } from './navigation/AccountBox';
import { GuidePanel } from './navigation/GuidePanel';
import {
  DEFAULT_SECTION_ID,
  getSection,
  sectionForLegacyTab,
  type AppIntent,
  type NavTab,
  type SectionId,
} from './navigation/sections';
import { DESKTOP_QUERY, useMediaQuery } from './navigation/useMediaQuery';
import { PageGuideBanner } from './components/PageGuideBanner';
import { DuplicatesPanel } from './cash/DuplicatesPanel';
import { SyncConflictModal } from './components/SyncConflictModal';
import { OnboardingWizardModal } from './components/OnboardingWizardModal';
import { LegalPagesView, LegalPageType } from './components/LegalPagesModal';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const DeadlinesSection = lazy(() =>
  import('./deadlines/DeadlinesSection').then((m) => ({ default: m.DeadlinesSection }))
);
const CashFlowView = lazy(() =>
  import('./components/CashFlowView').then((m) => ({ default: m.CashFlowView }))
);
const MembersView = lazy(() =>
  import('./components/MembersView').then((m) => ({ default: m.MembersView }))
);
const CardsView = lazy(() =>
  import('./components/CardsView').then((m) => ({ default: m.CardsView }))
);
const EventsView = lazy(() =>
  import('./components/EventsView').then((m) => ({ default: m.EventsView }))
);
const AssociationSection = lazy(() =>
  import('./settings/AssociationSection').then((m) => ({ default: m.AssociationSection }))
);
const ResetSection = lazy(() => import('./settings/ResetSection').then((m) => ({ default: m.ResetSection })));
const DriveSection = lazy(() => import('./settings/DriveSection').then((m) => ({ default: m.DriveSection })));
const YearArchiveSection = lazy(() =>
  import('./settings/YearArchiveSection').then((m) => ({ default: m.YearArchiveSection })),
);
const GadgetsSection = lazy(() =>
  import('./gadgets/GadgetsSection').then((m) => ({ default: m.GadgetsSection }))
);
const StaffSection = lazy(() =>
  import('./staff/StaffSection').then((m) => ({ default: m.StaffSection }))
);
const GovernanceSection = lazy(() =>
  import('./governance/GovernanceSection').then((m) => ({ default: m.GovernanceSection }))
);
const GrantsSection = lazy(() =>
  import('./grants/GrantsSection').then((m) => ({ default: m.GrantsSection }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const ImportExportSection = lazy(() =>
  import('./settings/ImportExportSection').then((m) => ({ default: m.ImportExportSection })),
);
const ReceiptSettingsSection = lazy(() =>
  import('./settings/ReceiptSettingsSection').then((m) => ({ default: m.ReceiptSettingsSection })),
);
const ReceiptsSection = lazy(() =>
  import('./receipts/ReceiptsSection').then((m) => ({ default: m.ReceiptsSection }))
);
const ReceiptIssuePanel = lazy(() =>
  import('./receipts/ReceiptIssuePanel').then((m) => ({ default: m.ReceiptIssuePanel })),
);
const DigitalCardPanel = lazy(() =>
  import('./cards/DigitalCardPanel').then((m) => ({
    default: m.DigitalCardPanel,
  }))
);

import {
  loadAppState,
  saveAppState,
  resetToEmpty2027,
  archiveFiscalYearState,
  exportBackupJSON,
  serializeAppStateCompact,
  parseBackupJSON,
  countAppStateRecords,
  hydrateAppState,
  bumpStateVersion,
  deriveAssociationId,
  deleteMemberFromState,
  deleteEventFromState,
  deleteBookingFromState,
  captureBookingRemoval,
  captureMemberRemoval,
  captureTransactionRemoval,
  captureTransactionRemovals,
  restoreTransactionRemoval,
  restoreTransactionRemovals,
  type TransactionRemoval,
  captureRecurringRemoval,
  removeRecurringFromState,
  restoreRecurringRemoval,
  type RecurringRemoval,
  restoreBookingRemoval,
  restoreMemberRemoval,
  deleteGadgetOrderFromState,
  deleteTransactionsFromState,
  deleteStaffMemberFromState,
  AppState,
} from './utils/storage';
import { findExistingReceiptForContext } from './utils/receipts';
import {
  loadLocalSnapshotRecord,
  saveLocalSnapshot,
  updateLastSyncedVersion,
  getLastDailyBackupDate,
  setLastDailyBackupDate,
  migrateLegacyLocalStorageSnapshots,
  clearLocalAccountData,
  subscribeLocalDbWriteStatus,
  saveSyncBase,
  loadSyncBase,
} from './utils/localDb';
import { mergeAppStates, sameData, syncNoticeText } from './utils/syncMerge';
import { anonymizeArchivedHealthData } from './utils/sanitize';
import { decideSyncAction, decideSaveAction } from './utils/syncOrder';
import { createSaveQueue, SaveQueue } from './utils/saveQueue';
import { newId } from './utils/ids';
import { buildYearOptions, currentYear, todayIso } from './utils/dates';
import {
  isFileSystemAccessSupported,
  openLocalDatabaseFileWithPicker,
  saveAsLocalDatabaseFileWithPicker,
  writeToLocalFileHandle,
  downloadLocalDatabaseFile,
} from './utils/localFileStorage';
import {
  Member,
  CashTransaction,
  EventItem,
  EventBooking,
  StaffMember,
  AssociationProfile,
  GadgetItem,
  GadgetOrder,
  AssociationRole,
  AssemblyMeeting,
  GrantItem,
  ArchivedFiscalYear,
  RecurringExpensePlan,
  DriveDbCandidate,
  DriveBackupReason,
  IssuedReceipt,
} from './types';
import { formatEuro } from './utils/finance';
import { useToast } from './ui/Toast';
import type { FundValues } from './cash/fundForm';
import { t, tPlural } from './i18n';
import { generateSystemNotifications } from './utils/notifications';
import {
  detectDuplicatesForNewTransactions,
  DUPLICATE_WINDOW_DAYS,
} from './utils/duplicates';
import {
  generateScheduledOccurrencesForPlan,
  buildTransactionFromOccurrence,
} from './utils/recurringExpenses';
import {
  initAuth,
  googleSignIn,
  logout,
  loadLiveDatabaseFromDrive,
  loadLiveDatabaseFileById,
  saveLiveDatabaseToDrive,
  ensureGestionaleDriveStructure,
  createDriveBackupSnapshot,
  checkDriveFileVersion,
  fetchGoogleFormResponses,
} from './services/googleWorkspace';
import { importFormResponses, keepFormResponseIds, type FormImportResult, type FormResponseRow } from './events/formImport';
import { useFormAutoImport } from './events/useFormAutoImport';
import { restoreStaffMember } from './staff/staffPage';
import { restoreRole } from './governance/governancePage';
import { restoreGrant } from './grants/grantsPage';
import { linkedToOrder, restoreGadgetOrder } from './gadgets/gadgetsPage';
import { receiptTabForIntent } from './settings/receiptSettingsPage';

function detectLegalRouteFromLocation(): LegalPageType | null {
  if (typeof window === 'undefined') return null;
  const path = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '');
  const hash = (window.location.hash || '').toLowerCase();
  const params = new URLSearchParams(window.location.search || '');
  const pageParam = (params.get('page') || '').toLowerCase();
  if (path === '/privacy' || hash === '#/privacy' || hash === '#privacy' || pageParam === 'privacy') {
    return 'privacy';
  }
  if (path === '/termini' || hash === '#/termini' || hash === '#termini' || pageParam === 'termini') {
    return 'termini';
  }
  return null;
}


// FIX 6: ruolo della scheda del browser (una sola scheda può modificare i dati)
type TabRole = 'pending' | 'writer' | 'reader';
const WRITER_TAB_LOCK_NAME = 'gestionale-asd-writer';

// Patch S-1: controllo delle modifiche fatte da altri dispositivi e limite oltre il quale l'unione chiede conferma.
const DRIVE_POLL_MS = 15_000;
const MAX_MERGE_REMOVALS = 10;

export default function App() {
  const toast = useToast();
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [appState, setAppState] = useState<AppState>(() => loadAppState(null));
  // Blocco 1.3: Block autosave from overwriting snapshot:local until initial auth & local snapshot loading finishes
  const [isStartupResolved, setIsStartupResolved] = useState<boolean>(false);
  // Navigazione (redesign tappa 2a): la sezione attiva viene dall'elenco centrale src/navigation/sections.ts.
  const [activeSectionId, setActiveSectionId] = useState<SectionId>(DEFAULT_SECTION_ID);
  const [isGuidePanelOpen, setIsGuidePanelOpen] = useState<boolean>(false);
  const [isNavMenuOpen, setIsNavMenuOpen] = useState<boolean>(false);
  const [isYearPickerOpen, setIsYearPickerOpen] = useState<boolean>(false);
  // Comando chiesto dalla ricerca, dalla guida o da "+ Incasso" (nuovo movimento, nuovo evento, nuova
  // iscrizione): il numero cambia a ogni richiesta; armed torna falso a ogni cambio pagina normale,
  // così tornando nella pagina la finestra non si riapre.
  const [pageRequest, setPageRequest] = useState<{ intent: AppIntent; seq: number; armed: boolean }>({
    intent: 'new-transaction',
    seq: 0,
    armed: false,
  });
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [isFullManualOpen, setIsFullManualOpen] = useState<boolean>(false);
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState<boolean>(false);
  const [driveAuthExpiredNotice, setDriveAuthExpiredNotice] = useState<boolean>(false);
  const [remoteUpdatedNotice, setRemoteUpdatedNotice] = useState<string | null>(null);
  // FIX anti-wipe: the Drive database could not be read -> saving is suspended until a successful retry
  const [drivePullFailed, setDrivePullFailed] = useState<boolean>(false);
  const [isOnboardingWizardOpen, setIsOnboardingWizardOpen] = useState<boolean>(false);
  const [standaloneLegalRoute, setStandaloneLegalRoute] = useState<LegalPageType | null>(() =>
    detectLegalRouteFromLocation()
  );
  const [modalLegalPage, setModalLegalPage] = useState<LegalPageType | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setStandaloneLegalRoute(detectLegalRouteFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);
  // IDs of transactions to check for duplicates (empty on normal app startup; populated only on initial import or when a new movement is added)
  const [targetDuplicateTxIds, setTargetDuplicateTxIds] = useState<string[]>([]);
  const hasUnsavedPreLoginEditsRef = useRef<boolean>(false);
  const appStateRef = useRef<AppState>(appState);
  appStateRef.current = appState;

  // Blocco 1.6: Track the highest version ever seen in this session (across local, remote, and undo history)
  const maxKnownVersionRef = useRef<number>(appState.version || 1);
  if ((appState.version || 1) > maxKnownVersionRef.current) {
    maxKnownVersionRef.current = appState.version || 1;
  }

  // Persisted ignored duplicate signatures and detection mode inside profile (so they are saved on Google Drive & Local File)
  const ignoredDuplicateSignatures = useMemo(
    () => appState.profile.ignoredDuplicateSignatures || [],
    [appState.profile.ignoredDuplicateSignatures]
  );
  const duplicateDetectionMode = appState.profile.duplicateDetectionMode || 'strict';

  // Local PC File (.json for PC / OneDrive / Dropbox) state
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [lastLocalSavedAt, setLastLocalSavedAt] = useState<string | null>(null);
  const localFileHandleRef = useRef<any | null>(null);
  const localJsonInputRef = useRef<HTMLInputElement | null>(null);

  // Blocco 1.7: Confirmation modal before opening a local .json file & prompt if pre-action backup fails
  const [pendingLocalFileOpenModal, setPendingLocalFileOpenModal] = useState<{
    isOpen: boolean;
    fileName: string;
    parsedState: AppState;
    handle?: any;
  } | null>(null);

  const [backupFailurePrompt, setBackupFailurePrompt] = useState<{
    isOpen: boolean;
    actionLabel: string;
    onProceedAnyway: () => void;
  } | null>(null);

  // Real-time Google Drive persistence state ("Salvataggio in diretta su Drive")
  const [driveSyncState, setDriveSyncState] = useState<DriveLiveSyncState>('idle');
  const [lastDriveSavedAt, setLastDriveSavedAt] = useState<string | null>(null);
  const liveDriveFileIdRef = useRef<string | undefined>(undefined);
  // Blocco 1.1: Native Google Drive file version string from the last load or save
  const knownDriveVersionRef = useRef<string | null>(null);
  // Patch S-1: ultima versione letta o scritta su Drive (base dell'unione automatica) e unione in corso.
  const syncBaseRef = useRef<AppState | null>(null);
  const mergeRemoteRef = useRef<
    ((remote: AppState, email: string, driveVersion?: string | null) => Promise<'merged' | 'needs-choice'>) | null
  >(null);
  const mergeDepthRef = useRef(0);
  // FIX anti-wipe: Drive writes are allowed ONLY after the remote database has been read successfully
  // in this session (or after confirming that no database exists yet on Drive).
  const driveReadyRef = useRef<boolean>(false);
  // FIX 2: React mirror of driveReadyRef so the UI can render the read-only overlay
  const [isDriveReady, setIsDriveReady] = useState<boolean>(false);
  const markDriveReady = (ready: boolean) => {
    driveReadyRef.current = ready;
    setIsDriveReady(ready);
  };
  // FIX 6: una sola scheda del browser alla volta può modificare i dati (Web Locks).
  // 'pending' = in attesa del lock, 'writer' = questa scheda modifica, 'reader' = sola lettura.
  const supportsTabLock =
    typeof navigator !== 'undefined' && !!navigator.locks && typeof navigator.locks.request === 'function';
  const tabRoleRef = useRef<TabRole>(supportsTabLock ? 'pending' : 'writer');
  const [tabRole, setTabRole] = useState<TabRole>(tabRoleRef.current);
  // true appena un'altra scheda ha preso il controllo: blocca subito le modifiche
  const writerLockLostRef = useRef<boolean>(false);
  const tabRoleDecidedRef = useRef<{ promise: Promise<TabRole>; resolve: (role: TabRole) => void } | null>(null);
  if (!tabRoleDecidedRef.current) {
    let resolveRole: (role: TabRole) => void = () => {};
    const promise = new Promise<TabRole>((resolve) => {
      resolveRole = resolve;
    });
    tabRoleDecidedRef.current = { promise, resolve: resolveRole };
    if (!supportsTabLock) resolveRole('writer');
  }
  const markTabRole = (role: TabRole) => {
    tabRoleRef.current = role;
    setTabRole(role);
    tabRoleDecidedRef.current?.resolve(role);
  };
  const isReadOnlyTab = () => tabRoleRef.current !== 'writer' || writerLockLostRef.current;

  // FIX 2: true when logged in with Google but the Drive database has not been loaded yet (or failed to load)
  const isEditingBlocked = () => !!googleUserEmailRef.current && !driveReadyRef.current;
  // FIX anti-wipe: number of records last seen on Drive (to refuse uploading an empty/shrunk state)
  const lastKnownRemoteCountRef = useRef<number>(0);
  // Pacchetto D-4: «Azzera gestionale» confermato (dopo la copia di sicurezza) può salvare su Drive un database vuoto
  // una volta sola; senza questo il blocco anti-cancellazione lasciava su Drive tutti i dati di prima.
  const allowEmptyOverwriteRef = useRef(false);
  const isHydratingFromDriveRef = useRef<boolean>(false);
  const lastSavedJsonRef = useRef<string>('');
  const initialDefaultJsonRef = useRef<string>('');
  if (!initialDefaultJsonRef.current) {
    initialDefaultJsonRef.current = serializeAppStateCompact(appState);
  }

  // Receipt Modal State
  const [receiptModal, setReceiptModal] = useState<{
    isOpen: boolean;
    member?: Member;
    booking?: EventBooking;
    transaction?: CashTransaction;
    gadgetOrder?: GadgetOrder;
    existingReceipt?: IssuedReceipt | null;
    initialOpenGmailPanel?: boolean;
  }>({
    isOpen: false,
  });

  // Digital Membership Card Modal State
  // Pacchetto D-7: «card» se si apre da un socio, altrimenti «design» (modello della tessera).
  const [digitalCardModal, setDigitalCardModal] = useState<{
    isOpen: boolean;
    mode: 'card' | 'design';
    memberId?: string;
  }>({
    isOpen: false,
    mode: 'design',
  });
  const openDigitalCard = (member?: Member) =>
    setDigitalCardModal(
      member ? { isOpen: true, mode: 'card', memberId: member.id } : { isOpen: true, mode: 'design' },
    );

  // Sync Conflict & Multiple DB Candidates Modal State (Phase 1.2 & 1.1)
  const [syncConflictModal, setSyncConflictModal] = useState<{
    isOpen: boolean;
    remoteState: AppState | null;
    candidates?: DriveDbCandidate[];
    selectedCandidateId?: string;
    isResolving?: boolean;
  }>({
    isOpen: false,
    remoteState: null,
  });

  const googleUserEmailRef = useRef<string | null>(googleUserEmail);
  googleUserEmailRef.current = googleUserEmail;

  // FIX anti-wipe: call BEFORE setGoogleUserEmail(). Blocks autosave & Drive writes until the pull finishes
  // and drops any pre-login snapshot that may already be sitting in the save queue.
  const beginGoogleSession = () => {
    markDriveReady(false);
    lastKnownRemoteCountRef.current = 0;
    liveDriveFileIdRef.current = undefined;
    knownDriveVersionRef.current = null;
    lastSavedJsonRef.current = '';
    driveSaveQueueRef.current?.cancelPending();
    setIsStartupResolved(false);
  };

  // Helper to strip volatile version/timestamp fields when comparing whether actual business data changed
  const getBusinessPayloadSignature = useCallback((state: AppState): string => {
    const { version: _v, updatedAt: _u, updatedBy: _b, ...businessData } = state;
    return JSON.stringify(businessData);
  }, []);

  const lastBusinessSignatureRef = useRef<string>(getBusinessPayloadSignature(appState));

  // Helper to trigger a background automatic backup on Google Drive before non-overwrite operations (e.g. bulk delete)
  const triggerPreActionDriveBackup = useCallback(
    (reason: DriveBackupReason) => {
      if (!googleUserEmailRef.current) return;
      void createDriveBackupSnapshot(appStateRef.current, reason).catch((err) => {
        console.warn(`Pre-action Drive backup (${reason}) skipped:`, err);
      });
    },
    []
  );

  // Blocco 1.7: Guaranteed pre-action backup before destructive replace/restore/reset/local-open operations.
  // Awaits the backup (on Drive if logged in, or local JSON download if not logged in); if it fails, asks the user before proceeding.
  const runWithGuaranteedPreActionBackup = useCallback(
    async (
      reason: DriveBackupReason,
      actionLabel: string,
      performAction: () => void
    ): Promise<void> => {
      const currentSnap = appStateRef.current;
      if (countAppStateRecords(currentSnap) === 0) {
        performAction();
        return;
      }

      if (googleUserEmailRef.current) {
        try {
          await createDriveBackupSnapshot(currentSnap, reason);
          performAction();
        } catch (err) {
          console.warn(`Pre-action Drive backup (${reason}) failed:`, err);
          setBackupFailurePrompt({
            isOpen: true,
            actionLabel,
            onProceedAnyway: performAction,
          });
        }
        return;
      }

      try {
        const safeSlug =
          (currentSnap.profile.name || 'ASD')
            .trim()
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'ASD';
        const backupFileName = `Backup_Automatico_${reason}_${safeSlug}_${currentSnap.profile.activeYear}_${todayIso()}.json`;
        downloadLocalDatabaseFile(backupFileName, exportBackupJSON(currentSnap));
        performAction();
      } catch (err) {
        console.warn(`Pre-action local backup (${reason}) failed:`, err);
        setBackupFailurePrompt({
          isOpen: true,
          actionLabel,
          onProceedAnyway: performAction,
        });
      }
    },
    []
  );

  // Push current state to Google Drive immediately (and trigger daily automatic backup if not yet done today)
  const pushStateToGoogleDriveNow = useCallback(async (stateToPush: AppState, email: string) => {
    // FIX 6: una scheda in sola lettura non scrive mai su Drive
    if (tabRoleRef.current !== 'writer') {
      throw new Error('READ_ONLY_TAB');
    }
    // FIX anti-wipe (1): never write before the remote DB was read in this session
    if (!driveReadyRef.current) {
      throw new Error('DRIVE_NOT_READY');
    }
    // FIX anti-wipe (2): never overwrite a populated remote DB with an empty state
    if (
      countAppStateRecords(stateToPush) === 0 &&
      lastKnownRemoteCountRef.current > 0 &&
      !allowEmptyOverwriteRef.current
    ) {
      setDriveSyncState('error');
      throw new Error('EMPTY_OVERWRITE_BLOCKED');
    }
    const jsonStr = serializeAppStateCompact(stateToPush);
    const assocId = deriveAssociationId(stateToPush.profile);
    if ((stateToPush.version || 1) > maxKnownVersionRef.current) {
      maxKnownVersionRef.current = stateToPush.version || 1;
    }
    setDriveSyncState('saving');
    try {
      const uploaded = await saveLiveDatabaseToDrive(
        jsonStr,
        liveDriveFileIdRef.current,
        {
          associationId: assocId,
          expectedDriveVersion: knownDriveVersionRef.current,
        }
      );
      liveDriveFileIdRef.current = uploaded.id;
      if (uploaded.version) {
        knownDriveVersionRef.current = String(uploaded.version);
      }
      lastSavedJsonRef.current = jsonStr;
      lastKnownRemoteCountRef.current = countAppStateRecords(stateToPush);
      allowEmptyOverwriteRef.current = false;
      syncBaseRef.current = stateToPush;
      await saveLocalSnapshot(email, stateToPush, stateToPush.version || 1);
      await updateLastSyncedVersion(email, stateToPush.version || 1);
      await saveSyncBase(email, stateToPush).catch(() => {});
      setDriveAuthExpiredNotice(false);
      setLastDriveSavedAt(
        new Date().toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setDriveSyncState('saved');

      // Phase 1.6: Automatic daily backup (once per calendar day on first save)
      const todayIsoDate = todayIso();
      const lastDaily = await getLastDailyBackupDate(email);
      if (lastDaily !== todayIsoDate && countAppStateRecords(stateToPush) > 0) {
        await setLastDailyBackupDate(email, todayIsoDate);
        void createDriveBackupSnapshot(stateToPush, 'daily').catch(() => {});
      }
    } catch (err: any) {
      // Blocco 1.1: Remote file was modified on another device since our last load/save
      if (err?.message === 'REMOTE_CHANGED') {
        driveSaveQueueRef.current?.cancelPending();
        if (liveDriveFileIdRef.current) {
          try {
            const loaded = await loadLiveDatabaseFileById(liveDriveFileIdRef.current, assocId);
            if (loaded && loaded.content) {
              const parsedRemote = parseBackupJSON(loaded.content);
              if (parsedRemote) {
                if (loaded.driveVersion) {
                  knownDriveVersionRef.current = String(loaded.driveVersion);
                }
                if ((parsedRemote.version || 1) > maxKnownVersionRef.current) {
                  maxKnownVersionRef.current = parsedRemote.version || 1;
                }
                // Patch S-1: Drive è cambiato da un altro dispositivo → unione automatica; il popup solo se serve scegliere
                const outcome = await mergeRemoteRef.current?.(parsedRemote, email, loaded.driveVersion);
                if (outcome === 'merged') return;
                setSyncConflictModal({
                  isOpen: true,
                  remoteState: parsedRemote,
                  selectedCandidateId: liveDriveFileIdRef.current,
                });
                setDriveSyncState('idle');
                return;
              }
            }
          } catch (loadErr) {
            console.warn('Errore caricamento versione remota durante conflitto:', loadErr);
          }
        }
      }
      if (err?.message === 'AUTH_REQUIRED') {
        setDriveAuthExpiredNotice(true);
      }
      console.warn('Google Drive save notice:', err);
      setDriveSyncState('error');
      throw err;
    }
  }, []);

  // Debounced, serialized SaveQueue instance (Phase 1.4)
  const driveSaveQueueRef = useRef<SaveQueue<AppState> | null>(null);
  if (!driveSaveQueueRef.current) {
    driveSaveQueueRef.current = createSaveQueue<AppState>(
      async (snapshotToSave) => {
        const email = googleUserEmailRef.current;
        if (!email) return;
        await pushStateToGoogleDriveNow(snapshotToSave, email);
      },
      2000
    );
  }

  // Patch S-1: svuota Annulla / Ripeti (gli stati salvati lì non contengono le modifiche dell'altro dispositivo)
  const clearUndoRedo = () => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoStack([]);
    setRedoStack([]);
  };

  // Apply remote state cleanly into memory & IndexedDB without triggering a save loop
  const applyRemoteStateLocally = useCallback(
    async (
      remoteState: AppState,
      email: string,
      modifiedTime?: string,
      driveVersion?: string | null
    ) => {
      isHydratingFromDriveRef.current = true;
      // FIX anti-wipe (3): a snapshot queued before this pull must never reach Drive
      driveSaveQueueRef.current?.cancelPending();
      lastKnownRemoteCountRef.current = countAppStateRecords(remoteState);
      if (driveVersion !== undefined) {
        knownDriveVersionRef.current = driveVersion ? String(driveVersion) : null;
      }
      if ((remoteState.version || 1) > maxKnownVersionRef.current) {
        maxKnownVersionRef.current = remoteState.version || 1;
      }
      const jsonStr = serializeAppStateCompact(remoteState);
      lastSavedJsonRef.current = jsonStr;
      lastBusinessSignatureRef.current = getBusinessPayloadSignature(remoteState);
      // Patch S-1: dati arrivati da Drive → nuova base dell'unione; Annulla non deve riportare indietro i dati altrui
      if (!sameData(appStateRef.current, remoteState)) clearUndoRedo();
      syncBaseRef.current = remoteState;
      appStateRef.current = remoteState;
      setAppState(remoteState);
      await saveLocalSnapshot(email, remoteState, remoteState.version || 1);
      await saveSyncBase(email, remoteState).catch(() => {});
      setDriveAuthExpiredNotice(false);
      const timeStr = modifiedTime
        ? new Date(modifiedTime).toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : new Date().toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          });
      setLastDriveSavedAt(timeStr);
      setDriveSyncState('saved');
      setTimeout(() => {
        isHydratingFromDriveRef.current = false;
      }, 300);
    },
    [getBusinessPayloadSignature]
  );

  // Patch S-1: unione automatica delle modifiche quando Drive è cambiato da un altro dispositivo.
  // Restituisce 'needs-choice' (e non tocca nulla) nei casi in cui deve scegliere la persona.
  const mergeRemoteIntoLocal = async (
    remoteState: AppState,
    email: string,
    driveVersion?: string | null,
  ): Promise<'merged' | 'needs-choice'> => {
    if (mergeDepthRef.current >= 3) return 'needs-choice';
    const storedBase = syncBaseRef.current ?? (await loadSyncBase(email).catch(() => null));
    // La base passa dalla stessa lettura dei dati di Drive: una base salvata da una versione precedente
    // dell'app non deve far sembrare "modificati là" tutti i record (e far risorgere quelli eliminati qui)
    const base = storedBase ? parseBackupJSON(serializeAppStateCompact(storedBase)) : null;
    const local = appStateRef.current;
    // Casi pericolosi: nessuna base conosciuta (copia vecchia) o Drive svuotato mentre qui ci sono dati
    if (!base) return 'needs-choice';
    if (countAppStateRecords(remoteState) === 0 && countAppStateRecords(local) > 0) return 'needs-choice';
    const result = mergeAppStates(base, local, remoteState);
    if (result.removedFromRemote > MAX_MERGE_REMOVALS) return 'needs-choice';

    if (driveVersion) knownDriveVersionRef.current = String(driveVersion);
    lastKnownRemoteCountRef.current = countAppStateRecords(remoteState);
    syncBaseRef.current = remoteState;
    void saveSyncBase(email, remoteState).catch(() => {});
    driveSaveQueueRef.current?.cancelPending();

    // Lo stesso dato cambiato dai due lati: la versione che perde va nei backup su Drive
    if (result.overlaps.length > 0) {
      const losing = result.overlaps[0].kept === 'local' ? remoteState : local;
      void createDriveBackupSnapshot(losing, 'pre-merge').catch(() => {});
    }
    const hasDetails = result.overlaps.length > 0 || result.keptDespiteDeletion.length > 0;

    // Niente da aggiungere ai dati di Drive: si prendono quelli (con l'avviso se qualcosa è stato scelto)
    if (sameData(result.state, remoteState)) {
      await applyRemoteStateLocally(remoteState, email, undefined, driveVersion);
      if (hasDetails) {
        setRemoteUpdatedNotice(syncNoticeText(result));
      } else {
        const plain = t('sync.merged');
        setRemoteUpdatedNotice(plain);
        setTimeout(() => setRemoteUpdatedNotice((prev) => (prev === plain ? null : prev)), 6000);
      }
      return 'merged';
    }
    const nextVersion =
      Math.max(local.version || 1, remoteState.version || 1, maxKnownVersionRef.current) + 1;
    maxKnownVersionRef.current = nextVersion;
    const merged: AppState = {
      ...result.state,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
      updatedBy: email,
    };
    clearUndoRedo();
    isHydratingFromDriveRef.current = true;
    lastBusinessSignatureRef.current = getBusinessPayloadSignature(merged);
    appStateRef.current = merged;
    setAppState(merged);
    setTimeout(() => {
      isHydratingFromDriveRef.current = false;
    }, 0);
    setRemoteUpdatedNotice(syncNoticeText(result));
    mergeDepthRef.current += 1;
    try {
      await pushStateToGoogleDriveNow(merged, email);
    } catch (err) {
      console.warn('Salvataggio dopo l\'unione non riuscito (riprovo con il prossimo salvataggio):', err);
    } finally {
      mergeDepthRef.current -= 1;
    }
    return 'merged';
  };
  mergeRemoteRef.current = mergeRemoteIntoLocal;

  // Pull latest state from the connected account's Google Drive ("database_gestionale_asd.json")
  // using optimistic concurrency (decideSyncAction) and per-account IndexedDB snapshot
  const pullStateFromGoogleDrive = useCallback(
    async (email: string) => {
      // FIX 6: decide prima se questa scheda può modificare i dati; in sola lettura non carica né scrive nulla
      const role = await tabRoleDecidedRef.current!.promise;
      if (role !== 'writer' || writerLockLostRef.current) return;
      setDriveSyncState('loading');
      try {
        // Ensure the "Gestionale ASD" folder structure exists on Drive (serialized under module lock)
        ensureGestionaleDriveStructure().catch(() => {});

        const idbRecord = await loadLocalSnapshotRecord(email);
        const inMemoryState = appStateRef.current;

        // Determine effective local state for this account.
        // FIX 2: data typed BEFORE login (local mode) is kept apart: it is used only to bootstrap an EMPTY Drive,
        // never compared/merged against a populated Drive database (that is how old local data overwrote Drive).
        const preLoginState: AppState | null =
          hasUnsavedPreLoginEditsRef.current && countAppStateRecords(inMemoryState) > 0
            ? inMemoryState
            : null;
        let localCandidate: AppState | null = idbRecord?.state || null;

        if (localCandidate && (localCandidate.version || 1) > maxKnownVersionRef.current) {
          maxKnownVersionRef.current = localCandidate.version || 1;
        }

        const remoteDb = await loadLiveDatabaseFromDrive({
          knownRootFolderId:
            localCandidate?.profile?.driveRootFolderId ||
            inMemoryState.profile?.driveRootFolderId,
          associationId: deriveAssociationId(
            localCandidate?.profile || inMemoryState.profile
          ),
        });

        const remoteState =
          remoteDb && remoteDb.content ? parseBackupJSON(remoteDb.content) : null;

        // FIX anti-wipe (4): a file exists but could not be parsed -> stop, never write over it
        if (remoteDb && remoteDb.content && !remoteState) {
          throw new Error('REMOTE_UNREADABLE');
        }
        lastKnownRemoteCountRef.current = countAppStateRecords(remoteState);
        markDriveReady(true);
        setDrivePullFailed(false);

        if (remoteDb?.fileId) {
          liveDriveFileIdRef.current = remoteDb.fileId;
        }
        if (remoteDb?.driveVersion) {
          knownDriveVersionRef.current = String(remoteDb.driveVersion);
        }
        if (remoteState && (remoteState.version || 1) > maxKnownVersionRef.current) {
          maxKnownVersionRef.current = remoteState.version || 1;
        }

        // If multiple database_gestionale_asd.json files were found on Drive, let user inspect/confirm
        if (remoteDb?.candidates && remoteDb.candidates.length > 1 && remoteState) {
          setSyncConflictModal({
            isOpen: true,
            remoteState,
            candidates: remoteDb.candidates,
            selectedCandidateId: remoteDb.fileId,
          });
          setDriveSyncState('idle');
          return;
        }

        const remoteCount = countAppStateRecords(remoteState);
        if (preLoginState) {
          if (remoteCount > 0) {
            // Keep a copy of the pre-login data, then continue with the Drive database
            try {
              await createDriveBackupSnapshot(preLoginState, 'pre-login-local');
            } catch (backupErr) {
              console.warn('Backup dati pre-login non riuscito (restano in questo browser):', backupErr);
            }
            setRemoteUpdatedNotice(
              'I dati inseriti prima dell\'accesso NON sono stati uniti al database su Drive: restano salvati in questo browser e in Backup_Automatici.'
            );
          } else if (countAppStateRecords(localCandidate) === 0) {
            // Drive is empty: first-time bootstrap from the data typed before login
            localCandidate = preLoginState;
          }
        }
        const localCount = countAppStateRecords(localCandidate);

        // Safety fast-paths when one side is completely empty (0 records) and the other has data
        if (remoteState && remoteCount > 0 && localCount === 0) {
          await applyRemoteStateLocally(
            remoteState,
            email,
            remoteDb?.modifiedTime,
            remoteDb?.driveVersion
          );
          return;
        }
        if (localCandidate && localCount > 0 && (!remoteState || remoteCount === 0)) {
          if (localCandidate !== inMemoryState) {
            isHydratingFromDriveRef.current = true;
            lastBusinessSignatureRef.current = getBusinessPayloadSignature(localCandidate);
            appStateRef.current = localCandidate;
            setAppState(localCandidate);
            setTimeout(() => {
              isHydratingFromDriveRef.current = false;
            }, 250);
          }
          await pushStateToGoogleDriveNow(localCandidate, email);
          return;
        }

        const decision = decideSyncAction(
          localCandidate,
          remoteState,
          idbRecord?.lastSyncedVersion ?? null
        );

        if (decision === 'use-remote' && remoteState) {
          await applyRemoteStateLocally(
            remoteState,
            email,
            remoteDb?.modifiedTime,
            remoteDb?.driveVersion
          );
          return;
        }

        if (decision === 'push-local') {
          const stateToUpload = localCandidate || inMemoryState;
          if (stateToUpload !== inMemoryState) {
            isHydratingFromDriveRef.current = true;
            lastBusinessSignatureRef.current = getBusinessPayloadSignature(stateToUpload);
            appStateRef.current = stateToUpload;
            setAppState(stateToUpload);
            setTimeout(() => {
              isHydratingFromDriveRef.current = false;
            }, 250);
          }
          await pushStateToGoogleDriveNow(stateToUpload, email);
          return;
        }

        if (decision === 'noop') {
          const syncedState = remoteState || localCandidate || inMemoryState;
          await applyRemoteStateLocally(
            syncedState,
            email,
            remoteDb?.modifiedTime,
            remoteDb?.driveVersion
          );
          if (
            remoteCount === 0 &&
            localCount === 0 &&
            !syncedState.profile?.onboardingCompleted
          ) {
            setIsOnboardingWizardOpen(true);
          }
          return;
        }

        // decision === 'conflict' -> Patch S-1: unione automatica; il popup solo se serve scegliere
        if (remoteState && localCandidate) {
          if (localCandidate !== inMemoryState) {
            isHydratingFromDriveRef.current = true;
            lastBusinessSignatureRef.current = getBusinessPayloadSignature(localCandidate);
            appStateRef.current = localCandidate;
            setAppState(localCandidate);
            setTimeout(() => {
              isHydratingFromDriveRef.current = false;
            }, 250);
          }
          const outcome = await mergeRemoteRef.current?.(remoteState, email, remoteDb?.driveVersion);
          if (outcome === 'merged') return;
          setSyncConflictModal({
            isOpen: true,
            remoteState,
            candidates: remoteDb?.candidates,
            selectedCandidateId: remoteDb?.fileId,
          });
          setDriveSyncState('idle');
          return;
        }
      } catch (err: any) {
        if (err?.message === 'AUTH_REQUIRED') {
          setDriveAuthExpiredNotice(true);
        }
        if (!driveReadyRef.current) {
          setDrivePullFailed(true);
        }
        console.warn('Background Drive sync notice:', err);
        setDriveSyncState('error');
      } finally {
        setIsStartupResolved(true);
      }
    },
    [applyRemoteStateLocally, getBusinessPayloadSignature, pushStateToGoogleDriveNow]
  );

  // Handlers for SyncConflictModal (Phase 1.2)
  const handleResolveConflictUseRemote = useCallback(async () => {
    const email = googleUserEmailRef.current;
    const remoteState = syncConflictModal.remoteState;
    if (!remoteState || !email) {
      setSyncConflictModal({ isOpen: false, remoteState: null });
      return;
    }
    setSyncConflictModal((prev) => ({ ...prev, isResolving: true }));
    try {
      // Save local state as a pre-overwrite backup on Drive before replacing it with remote
      if (countAppStateRecords(appStateRef.current) > 0) {
        await createDriveBackupSnapshot(appStateRef.current, 'pre-overwrite').catch(() => {});
      }
      await applyRemoteStateLocally(remoteState, email);
      setSyncConflictModal({ isOpen: false, remoteState: null });
    } finally {
      setSyncConflictModal((prev) => ({ ...prev, isResolving: false }));
    }
  }, [applyRemoteStateLocally, syncConflictModal.remoteState]);

  const handleResolveConflictPushLocal = useCallback(async () => {
    const email = googleUserEmailRef.current;
    const remoteState = syncConflictModal.remoteState;
    if (!email) {
      setSyncConflictModal({ isOpen: false, remoteState: null });
      return;
    }
    setSyncConflictModal((prev) => ({ ...prev, isResolving: true }));
    try {
      // Save remote state as a pre-overwrite backup on Drive before overwriting it with local
      if (remoteState && countAppStateRecords(remoteState) > 0) {
        await createDriveBackupSnapshot(remoteState, 'pre-overwrite').catch(() => {});
      }
      const currentLocal = appStateRef.current;
      const nextVersion =
        Math.max(
          currentLocal.version || 1,
          remoteState?.version || 1,
          maxKnownVersionRef.current
        ) + 1;
      maxKnownVersionRef.current = nextVersion;
      const bumpedLocal: AppState = {
        ...currentLocal,
        version: nextVersion,
        updatedAt: new Date().toISOString(),
        updatedBy: email,
      };
      // User explicitly chose to overwrite the remote file in conflict modal:
      // re-read the CURRENT Drive version so the write is still protected by the optimistic lock
      if (liveDriveFileIdRef.current) {
        const meta = await checkDriveFileVersion(liveDriveFileIdRef.current);
        knownDriveVersionRef.current = meta?.version ? String(meta.version) : null;
      }
      isHydratingFromDriveRef.current = true;
      lastBusinessSignatureRef.current = getBusinessPayloadSignature(bumpedLocal);
      appStateRef.current = bumpedLocal;
      setAppState(bumpedLocal);
      setTimeout(() => {
        isHydratingFromDriveRef.current = false;
      }, 250);
      await pushStateToGoogleDriveNow(bumpedLocal, email);
      setSyncConflictModal({ isOpen: false, remoteState: null });
    } finally {
      setSyncConflictModal((prev) => ({ ...prev, isResolving: false }));
    }
  }, [getBusinessPayloadSignature, pushStateToGoogleDriveNow, syncConflictModal.remoteState]);

  const handleSelectDriveCandidate = useCallback(
    async (fileId: string) => {
      setSyncConflictModal((prev) => ({ ...prev, isResolving: true }));
      try {
        const assocId = deriveAssociationId(appStateRef.current.profile);
        const loaded = await loadLiveDatabaseFileById(fileId, assocId);
        if (loaded && loaded.content) {
          const parsed = parseBackupJSON(loaded.content);
          if (parsed) {
            liveDriveFileIdRef.current = fileId;
            if (loaded.driveVersion) {
              knownDriveVersionRef.current = String(loaded.driveVersion);
            }
            if ((parsed.version || 1) > maxKnownVersionRef.current) {
              maxKnownVersionRef.current = parsed.version || 1;
            }
            setSyncConflictModal((prev) => ({
              ...prev,
              remoteState: parsed,
              selectedCandidateId: fileId,
              isResolving: false,
            }));
            return;
          }
        }
      } catch (err) {
        console.warn('Errore caricamento candidato Drive:', err);
      }
      setSyncConflictModal((prev) => ({ ...prev, isResolving: false }));
    },
    []
  );

  // Blocco 1.3 & 1.4: Migrate legacy localStorage snapshots first, then initialize Google Auth
  // and load snapshot:local if no Google session is active before enabling the autosave effect.
  useEffect(() => {
    let isCancelled = false;
    let unsubscribeAuth: (() => void) | null = null;

    (async () => {
      await migrateLegacyLocalStorageSnapshots(hydrateAppState);
      if (isCancelled) return;

      unsubscribeAuth = initAuth(
        (user) => {
          if (isCancelled) return;
          const email = user.email || user.displayName || 'Account Google Connesso';
          beginGoogleSession();
          setGoogleUserEmail(email);
          setDriveAuthExpiredNotice(false);
        },
        async () => {
          if (isCancelled) return;
          markDriveReady(false);
          driveSaveQueueRef.current?.cancelPending();
          setDrivePullFailed(false);
          setGoogleUserEmail(null);
          setDriveSyncState('idle');
          setLastDriveSavedAt(null);
          liveDriveFileIdRef.current = undefined;
          knownDriveVersionRef.current = null;

          // Load local unauthenticated snapshot from IndexedDB without bumping version
          try {
            const localRecord = await loadLocalSnapshotRecord('local');
            if (!isCancelled && localRecord?.state) {
              isHydratingFromDriveRef.current = true;
              const restoredLocal = hydrateAppState(
                localRecord.state,
                localRecord.state.profile?.activeYear || currentYear()
              );
              if ((restoredLocal.version || 1) > maxKnownVersionRef.current) {
                maxKnownVersionRef.current = restoredLocal.version || 1;
              }
              lastBusinessSignatureRef.current = getBusinessPayloadSignature(restoredLocal);
              appStateRef.current = restoredLocal;
              setAppState(restoredLocal);
              setTimeout(() => {
                isHydratingFromDriveRef.current = false;
              }, 100);
            }
          } catch (err) {
            console.warn('Impossibile caricare snapshot:local all\'avvio:', err);
          } finally {
            if (!isCancelled) {
              setIsStartupResolved(true);
            }
          }
        }
      );
    })();

    return () => {
      isCancelled = true;
      if (unsubscribeAuth) unsubscribeAuth();
    };
  }, [getBusinessPayloadSignature]);

  // When the connected Google profile changes, sync with that Google account's Drive ("Gestionale ASD / 07_Backup_Sistema / database_gestionale_asd.json")
  useEffect(() => {
    if (googleUserEmail) {
      pullStateFromGoogleDrive(googleUserEmail).then(() => {
        hasUnsavedPreLoginEditsRef.current = false;
      });
    }
  }, [googleUserEmail, pullStateFromGoogleDrive]);

  // Auto-save in real time on every change to Local IndexedDB, Local PC File, and Google Drive (via SaveQueue)
  useEffect(() => {
    // FIX 6: una scheda in sola lettura non scrive nulla (né IndexedDB, né file, né Drive)
    if (isReadOnlyTab()) return;
    // Blocco 1.3: Do not write anything until startup resolution has finished loading Drive or snapshot:local
    if (!isStartupResolved || isHydratingFromDriveRef.current || syncConflictModal.isOpen) return;

    const currentSignature = getBusinessPayloadSignature(appState);
    const hasBusinessDataChanged = currentSignature !== lastBusinessSignatureRef.current;

    // If business data changed, bump version (using maxKnownVersionRef floor) + updatedAt + updatedBy
    let effectiveState = appState;
    if (hasBusinessDataChanged) {
      lastBusinessSignatureRef.current = currentSignature;
      effectiveState = bumpStateVersion(
        appState,
        googleUserEmail,
        maxKnownVersionRef.current
      );
      if ((effectiveState.version || 1) > maxKnownVersionRef.current) {
        maxKnownVersionRef.current = effectiveState.version || 1;
      }
      isHydratingFromDriveRef.current = true;
      appStateRef.current = effectiveState;
      setAppState(effectiveState);
      setTimeout(() => {
        isHydratingFromDriveRef.current = false;
      }, 0);
    }

    const currentCompactJson = serializeAppStateCompact(effectiveState);
    // FIX 2: hasUnsavedPreLoginEditsRef is set only by real user edits (applyAction/undo/redo/profile),
    // not by restoring an old local snapshot at startup.

    // Blocco 1.3: Persist account-scoped snapshot in IndexedDB (never write snapshot:local when logged in with Google)
    if (googleUserEmail) {
      // FIX anti-wipe (5): until the Drive pull succeeded, the in-memory state is NOT this account's data
      if (!driveReadyRef.current) return;
      saveAppState(effectiveState, googleUserEmail);
    } else {
      saveAppState(effectiveState, 'local');
    }

    // If a local PC file handle is connected via File System Access API, write indented JSON to it
    if (localFileHandleRef.current) {
      const handle = localFileHandleRef.current;
      writeToLocalFileHandle(handle, exportBackupJSON(effectiveState))
        .then(() => {
          setLastLocalSavedAt(
            new Date().toLocaleTimeString('it-IT', {
              hour: '2-digit',
              minute: '2-digit',
            })
          );
        })
        .catch((err) => {
          console.warn('Auto-save to local file handle notice:', err);
        });
    }

    if (!googleUserEmail) return;
    if (currentCompactJson === lastSavedJsonRef.current) return;

    // Enqueue into the serialized 2000ms debounced Drive save queue
    driveSaveQueueRef.current?.enqueue(effectiveState);
  }, [
    appState,
    googleUserEmail,
    getBusinessPayloadSignature,
    isStartupResolved,
    syncConflictModal.isOpen,
  ]);

  // Blocco 1.1: Check remote Drive file version on periodic 60s poll and when tab returns to foreground
  const checkRemoteDriveUpdates = useCallback(async () => {
    if (isReadOnlyTab()) return; // FIX 6
    const email = googleUserEmailRef.current;
    const fileId = liveDriveFileIdRef.current;
    if (
      !email ||
      !fileId ||
      isHydratingFromDriveRef.current ||
      syncConflictModal.isOpen ||
      driveSaveQueueRef.current?.getStatus() === 'saving'
    ) {
      return;
    }

    try {
      const meta = await checkDriveFileVersion(fileId);
      if (!meta || meta.trashed) return;

      const currentState = appStateRef.current;
      const currentCompact = serializeAppStateCompact(currentState);
      const hasLocalPending =
        driveSaveQueueRef.current?.getStatus() === 'pending' ||
        (lastSavedJsonRef.current !== '' && currentCompact !== lastSavedJsonRef.current);

      const action = decideSaveAction({
        knownDriveVersion: knownDriveVersionRef.current,
        currentDriveVersion: meta.version,
        hasLocalPending,
      });

      if (action === 'pull-remote') {
        const assocId = deriveAssociationId(currentState.profile);
        const loaded = await loadLiveDatabaseFileById(fileId, assocId);
        if (loaded && loaded.content) {
          const parsedRemote = parseBackupJSON(loaded.content);
          // FIX anti-wipe (6): remote became empty while we hold data -> ask, never apply silently
          if (
            parsedRemote &&
            countAppStateRecords(parsedRemote) === 0 &&
            countAppStateRecords(currentState) > 0
          ) {
            setSyncConflictModal({
              isOpen: true,
              remoteState: parsedRemote,
              selectedCandidateId: fileId,
            });
            return;
          }
          if (parsedRemote) {
            await applyRemoteStateLocally(
              parsedRemote,
              email,
              loaded.modifiedTime || meta.modifiedTime,
              loaded.driveVersion || meta.version
            );
            setRemoteUpdatedNotice('Dati aggiornati da un altro dispositivo');
            setTimeout(() => {
              setRemoteUpdatedNotice((prev) =>
                prev === 'Dati aggiornati da un altro dispositivo' ? null : prev
              );
            }, 6000);
          }
        }
        return;
      }

      if (action === 'conflict') {
        driveSaveQueueRef.current?.cancelPending();
        const assocId = deriveAssociationId(currentState.profile);
        const loaded = await loadLiveDatabaseFileById(fileId, assocId);
        if (loaded && loaded.content) {
          const parsedRemote = parseBackupJSON(loaded.content);
          if (parsedRemote) {
            knownDriveVersionRef.current =
              loaded.driveVersion || meta.version || knownDriveVersionRef.current;
            if ((parsedRemote.version || 1) > maxKnownVersionRef.current) {
              maxKnownVersionRef.current = parsedRemote.version || 1;
            }
            // Patch S-1: unione automatica; il popup solo se serve scegliere
            const outcome = await mergeRemoteRef.current?.(
              parsedRemote,
              email,
              loaded.driveVersion || meta.version,
            );
            if (outcome === 'merged') return;
            setSyncConflictModal({
              isOpen: true,
              remoteState: parsedRemote,
              selectedCandidateId: fileId,
            });
            setDriveSyncState('idle');
          }
        }
        return;
      }

      if (action === 'write') {
        if (driveSaveQueueRef.current?.getStatus() === 'pending') {
          await driveSaveQueueRef.current.flush();
        } else if (currentCompact !== lastSavedJsonRef.current) {
          driveSaveQueueRef.current?.enqueue(currentState);
        }
      }
    } catch (err: any) {
      if (err?.message === 'AUTH_REQUIRED') {
        setDriveAuthExpiredNotice(true);
      }
    }
  }, [applyRemoteStateLocally, syncConflictModal.isOpen]);

  // Flush pending Drive saves when tab becomes hidden or before unload; check remote version when tab becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void driveSaveQueueRef.current?.flush();
      } else if (document.visibilityState === 'visible') {
        void checkRemoteDriveUpdates();
      }
    };
    const handleBeforeUnload = () => {
      void driveSaveQueueRef.current?.flush();
    };
    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [checkRemoteDriveUpdates]);

  // Periodic Automatic Google Drive Sync & Remote Change Poll (Patch S-1: every 15 seconds, prima 60)
  useEffect(() => {
    if (!googleUserEmail) return;
    const interval = setInterval(async () => {
      if (isReadOnlyTab()) return; // FIX 6
      if (!driveReadyRef.current || isHydratingFromDriveRef.current || syncConflictModal.isOpen) return;
      if (liveDriveFileIdRef.current) {
        await checkRemoteDriveUpdates();
        return;
      }
      if (driveSaveQueueRef.current?.getStatus() === 'pending') {
        await driveSaveQueueRef.current.flush();
        return;
      }
      const currentState = appStateRef.current;
      const currentCompactJson = serializeAppStateCompact(currentState);
      if (currentCompactJson !== lastSavedJsonRef.current || !liveDriveFileIdRef.current) {
        driveSaveQueueRef.current?.enqueue(currentState);
      }
    }, DRIVE_POLL_MS);
    return () => clearInterval(interval);
  }, [checkRemoteDriveUpdates, googleUserEmail, syncConflictModal.isOpen]);

  // Blocco 1.7: Connect / Open a Local PC .json File -> show confirmation dialog with summary first
  const handleConnectLocalFile = async () => {
    if (isFileSystemAccessSupported()) {
      try {
        const res = await openLocalDatabaseFileWithPicker();
        if (res) {
          const parsed = parseBackupJSON(res.content);
          if (parsed) {
            setPendingLocalFileOpenModal({
              isOpen: true,
              fileName: res.fileName,
              parsedState: parsed,
              handle: res.handle,
            });
            return;
          }
        }
      } catch {
        // Fallback to standard file input below
      }
    }
    localJsonInputRef.current?.click();
  };

  const handleFallbackLocalFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      const parsed = parseBackupJSON(content);
      if (parsed) {
        setPendingLocalFileOpenModal({
          isOpen: true,
          fileName: file.name,
          parsedState: parsed,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmPendingLocalFileOpen = async () => {
    if (!pendingLocalFileOpenModal) return;
    const { fileName, parsedState, handle } = pendingLocalFileOpenModal;
    setPendingLocalFileOpenModal(null);
    if (!guardEdit()) return;

    await runWithGuaranteedPreActionBackup(
      'pre-overwrite',
      `Apertura file locale "${fileName}"`,
      () => {
        if (handle) {
          localFileHandleRef.current = handle;
        }
        setLocalFileName(fileName);
        const bumped = bumpStateVersion(
          parsedState,
          googleUserEmailRef.current,
          maxKnownVersionRef.current
        );
        maxKnownVersionRef.current = Math.max(
          maxKnownVersionRef.current,
          bumped.version || 1,
          parsedState.version || 1
        );
        lastBusinessSignatureRef.current = getBusinessPayloadSignature(bumped);
        appStateRef.current = bumped;
        setAppState(bumped);
        setLastLocalSavedAt(
          new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
        );
      }
    );
  };

  // Save immediately to Local PC .json File
  const handleSaveLocalFile = async () => {
    const jsonStr = exportBackupJSON(appState);
    const defaultName =
      localFileName ||
      `Database_${appState.profile.name.replace(/\s+/g, '_')}_${appState.profile.activeYear}.json`;

    if (localFileHandleRef.current) {
      try {
        const ok = await writeToLocalFileHandle(localFileHandleRef.current, jsonStr);
        if (ok) {
          setLastLocalSavedAt(
            new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
          );
          return;
        }
      } catch {
        // Fallback below if handle permission expired
      }
    }

    if (isFileSystemAccessSupported()) {
      const res = await saveAsLocalDatabaseFileWithPicker(defaultName, jsonStr);
      if (res) {
        localFileHandleRef.current = res.handle;
        setLocalFileName(res.fileName);
        setLastLocalSavedAt(
          new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
        );
        return;
      }
      return;
    }

    downloadLocalDatabaseFile(defaultName, jsonStr);
    setLocalFileName(defaultName);
    setLastLocalSavedAt(
      new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
    );
  };

  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState<boolean>(false);
  const [logoutUnsavedWarning, setLogoutUnsavedWarning] = useState<boolean>(false);

  const handleGoogleSignIn = async (forceConsent: boolean = false) => {
    try {
      const res = await googleSignIn(Boolean(forceConsent));
      if (res?.user) {
        const email = res.user.email || res.user.displayName || 'Account Google Connesso';
        const currentEmail = googleUserEmailRef.current;
        const isSameAccount =
          !!currentEmail && currentEmail.trim().toLowerCase() === email.trim().toLowerCase();
        if (isSameAccount) {
          // Token refresh for the account already in use: keep in-memory data, do not reset the session
          setDriveAuthExpiredNotice(false);
          if (!driveReadyRef.current) {
            void pullStateFromGoogleDrive(email);
          } else if (
            serializeAppStateCompact(appStateRef.current) !== lastSavedJsonRef.current
          ) {
            driveSaveQueueRef.current?.enqueue(appStateRef.current);
          }
        } else {
          beginGoogleSession();
          setGoogleUserEmail(email);
        }
      }
    } catch (err) {
      console.error('Google Sign-In error:', err);
    }
  };

  const handleGoogleLogout = async () => {
    setLogoutUnsavedWarning(false);
    setIsLogoutModalOpen(true);
  };

  // Blocco 1.5: Verify Drive flush succeeded before wiping local data on logout
  const confirmGoogleLogout = async (wipeLocalData: boolean) => {
    const emailToClear = googleUserEmail;
    let flushFailed = false;
    try {
      await driveSaveQueueRef.current?.flush();
    } catch {
      flushFailed = true;
    }

    if (wipeLocalData) {
      const queueStatus = driveSaveQueueRef.current?.getStatus();
      const currentCompact = serializeAppStateCompact(appStateRef.current);
      const hasUnsavedToDrive =
        flushFailed ||
        queueStatus === 'error' ||
        queueStatus === 'pending' ||
        queueStatus === 'saving' ||
        (countAppStateRecords(appStateRef.current) > 0 &&
          currentCompact !== lastSavedJsonRef.current);

      if (hasUnsavedToDrive) {
        setLogoutUnsavedWarning(true);
        setIsLogoutModalOpen(true);
        return;
      }
    }

    setLogoutUnsavedWarning(false);
    setIsLogoutModalOpen(false);
    await logout();
    markDriveReady(false);
    driveSaveQueueRef.current?.cancelPending();
    setDrivePullFailed(false);
    setGoogleUserEmail(null);
    setDriveSyncState('idle');
    setLastDriveSavedAt(null);
    liveDriveFileIdRef.current = undefined;
    knownDriveVersionRef.current = null;

    if (wipeLocalData) {
      await clearLocalAccountData(emailToClear);
      const cleanState = resetToEmpty2027(null);
      isHydratingFromDriveRef.current = true;
      appStateRef.current = cleanState;
      maxKnownVersionRef.current = cleanState.version || 1;
      lastBusinessSignatureRef.current = getBusinessPayloadSignature(cleanState);
      lastSavedJsonRef.current = '';
      undoStackRef.current = [];
      redoStackRef.current = [];
      setUndoStack([]);
      setRedoStack([]);
      setTargetDuplicateTxIds([]);
      setAppState(cleanState);
      setTimeout(() => {
        isHydratingFromDriveRef.current = false;
      }, 200);
    }
  };


  // FIX 9: automatic duplicate check ONLY for newly imported or newly added transactions (targetDuplicateTxIds),
  // each compared only with movements within ±DUPLICATE_WINDOW_DAYS days. Never runs on startup, never on the whole ledger.
  const duplicateGroups = useMemo(
    () =>
      detectDuplicatesForNewTransactions(
        targetDuplicateTxIds,
        appState.transactions,
        appState.members,
        appState.staff,
        DUPLICATE_WINDOW_DAYS,
        ignoredDuplicateSignatures,
        duplicateDetectionMode
      ),
    [
      targetDuplicateTxIds,
      appState.transactions,
      appState.members,
      appState.staff,
      ignoredDuplicateSignatures,
      duplicateDetectionMode,
    ]
  );

  const totalExtraDuplicatesCount = useMemo(
    () => duplicateGroups.reduce((acc, g) => acc + g.duplicateTransactions.length, 0),
    [duplicateGroups]
  );

  // Phase 6.2: Reference date tick updated once per minute so notifications are memoized across unrelated renders
  const [notifMinuteTick, setNotifMinuteTick] = useState<number>(() =>
    Math.floor(Date.now() / 60_000)
  );
  useEffect(() => {
    const timer = setInterval(() => {
      setNotifMinuteTick(Math.floor(Date.now() / 60_000));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  // System notifications across all modules (memoized, filtered by user-resolved or postponed notifications)
  const notifications = useMemo(
    () =>
      generateSystemNotifications(
        appState.members,
        appState.bookings,
        appState.events,
        appState.gadgetOrders,
        appState.roles,
        appState.assemblies,
        new Date(notifMinuteTick * 60_000),
        appState.grants,
        appState.transactions,
        ignoredDuplicateSignatures,
        appState.profile.notificationResolutions,
        appState.profile.customDeadlines || [],
        appState.profile.completedDeadlineIds || [],
        duplicateDetectionMode,
        appState.staff,
        appState.profile.activeYear,
        appState.profile.staffThresholds,
        duplicateGroups,
        appState.receipts
      ),
    [
      appState.members,
      appState.bookings,
      appState.events,
      appState.gadgetOrders,
      appState.roles,
      appState.assemblies,
      notifMinuteTick,
      appState.grants,
      appState.transactions,
      duplicateGroups,
      ignoredDuplicateSignatures,
      appState.profile.notificationResolutions,
      appState.profile.customDeadlines,
      appState.profile.completedDeadlineIds,
      duplicateDetectionMode,
      appState.staff,
      appState.profile.activeYear,
      appState.profile.staffThresholds,
      appState.receipts,
    ]
  );

  // --- Multi-Step Undo / Redo History Stack (up to 30 operations, Phase 2.4 pure applyAction) ---
  const [undoStack, setUndoStack] = useState<{ state: AppState; label: string }[]>([]);
  const [redoStack, setRedoStack] = useState<{ state: AppState; label: string }[]>([]);
  const undoStackRef = useRef<{ state: AppState; label: string }[]>([]);
  const redoStackRef = useRef<{ state: AppState; label: string }[]>([]);
  const lastActionTimestampRef = useRef<number>(0);

  // FIX 6: all'avvio questa scheda prova a diventare l'unica che modifica i dati.
  // Se un'altra scheda lo è già, questa resta in sola lettura con il pulsante "Usa questa scheda".
  useEffect(() => {
    if (!supportsTabLock) return;
    let releaseWriterLock: () => void = () => {};
    const heldUntilClose = new Promise<void>((resolve) => {
      releaseWriterLock = resolve;
    });
    // Attende fino a 2 s: dopo un ricaricamento la pagina precedente libera il controllo con un
    // piccolo ritardo, e la scheda non deve finire in sola lettura per questo.
    const giveUp = new AbortController();
    const giveUpTimer = setTimeout(() => giveUp.abort(), 2000);
    let acquired = false;
    navigator.locks
      .request(WRITER_TAB_LOCK_NAME, { signal: giveUp.signal }, async () => {
        clearTimeout(giveUpTimer);
        acquired = true;
        markTabRole('writer');
        await heldUntilClose;
      })
      .catch(async () => {
        clearTimeout(giveUpTimer);
        if (!acquired) {
          // Un'altra scheda sta già modificando i dati
          markTabRole('reader');
          return;
        }
        // Un'altra scheda ha premuto "Usa questa scheda": niente più modifiche qui.
        // Si salva su Drive solo quello che era già in attesa, poi sola lettura.
        writerLockLostRef.current = true;
        try {
          await driveSaveQueueRef.current?.flush();
        } catch {
          // il salvataggio in attesa è fallito: la nuova scheda ricarica comunque da Drive
        }
        markTabRole('reader');
      });
    return () => {
      clearTimeout(giveUpTimer);
      giveUp.abort();
      releaseWriterLock();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FIX 6: "Usa questa scheda": prende il controllo dalla scheda che lo aveva e ricarica i dati
  const handleUseThisTab = async () => {
    if (supportsTabLock) {
      await new Promise<void>((resolve) => {
        navigator.locks
          .request(WRITER_TAB_LOCK_NAME, { steal: true }, () => {
            resolve();
            return new Promise<void>(() => {}); // tenuto fino al ricaricamento della pagina
          })
          .catch(() => resolve());
      });
    }
    window.location.reload();
  };

  // FIX 6: avviso persistente se il browser non riesce a salvare i dati sul dispositivo
  const [localDbWriteFailed, setLocalDbWriteFailed] = useState<boolean>(false);
  useEffect(() => subscribeLocalDbWriteStatus((ok) => setLocalDbWriteFailed(!ok)), []);

  // FIX 2: refuses edits while the Drive database is not loaded; records genuine pre-login edits
  const guardEdit = (): boolean => {
    if (isReadOnlyTab()) {
      setRemoteUpdatedNotice('Modifica NON salvata: il gestionale è aperto in un\'altra scheda.');
      return false;
    }
    if (isEditingBlocked()) {
      setRemoteUpdatedNotice(
        'Modifica NON salvata: il database non è ancora stato caricato da Google Drive.'
      );
      return false;
    }
    if (!googleUserEmailRef.current) {
      hasUnsavedPreLoginEditsRef.current = true;
    }
    return true;
  };

  const applyAction = useCallback(
    (label: string, updater: (prev: AppState) => AppState, options?: { recordUndo?: boolean }): boolean => {
      if (!guardEdit()) return false;
      const prev = appStateRef.current;
      const rawNext = updater(prev);
      if (rawNext === prev) return false;
      const recordUndo = options?.recordUndo !== false;

      if ((prev.version || 1) > maxKnownVersionRef.current) {
        maxKnownVersionRef.current = prev.version || 1;
      }
      if ((rawNext.version || 1) > maxKnownVersionRef.current) {
        maxKnownVersionRef.current = rawNext.version || 1;
      }

      const now = Date.now();
      // Coalesce sub-actions fired synchronously within the same UI click (<50ms) into a single atomic Undo entry
      const isCompositeSubAction = now - lastActionTimestampRef.current < 50;
      lastActionTimestampRef.current = now;

      if (recordUndo && !isCompositeSubAction) {
        const nextUndo = [{ state: prev, label }, ...undoStackRef.current].slice(0, 30);
        undoStackRef.current = nextUndo;
        setUndoStack(nextUndo);
        redoStackRef.current = [];
        setRedoStack([]);
      }

      // Blocco 1.6: Ensure any state transition (including Restore or Reset) never carries a version lower than maxKnownVersionRef
      const bumpedNext = bumpStateVersion(
        rawNext,
        googleUserEmailRef.current,
        maxKnownVersionRef.current
      );
      maxKnownVersionRef.current = Math.max(
        maxKnownVersionRef.current,
        bumpedNext.version || 1
      );
      lastBusinessSignatureRef.current = getBusinessPayloadSignature(bumpedNext);
      appStateRef.current = bumpedNext;
      setAppState(bumpedNext);
      return true;
    },
    [getBusinessPayloadSignature]
  );

  const handleUndo = useCallback(() => {
    const currentUndo = undoStackRef.current;
    if (currentUndo.length === 0) return;
    if (!guardEdit()) return;
    const [latest, ...rest] = currentUndo;
    const currentSnap = appStateRef.current;
    if ((currentSnap.version || 1) > maxKnownVersionRef.current) {
      maxKnownVersionRef.current = currentSnap.version || 1;
    }
    const nextRedo = [{ state: currentSnap, label: latest.label }, ...redoStackRef.current].slice(
      0,
      30
    );
    // Blocco 1.6: Bump undone state to maxKnownVersion + 1 so it never looks older than remote Drive state
    const bumpedUndoState = bumpStateVersion(
      latest.state,
      googleUserEmailRef.current,
      maxKnownVersionRef.current
    );
    maxKnownVersionRef.current = Math.max(
      maxKnownVersionRef.current,
      bumpedUndoState.version || 1
    );
    lastBusinessSignatureRef.current = getBusinessPayloadSignature(bumpedUndoState);
    undoStackRef.current = rest;
    redoStackRef.current = nextRedo;
    appStateRef.current = bumpedUndoState;
    setUndoStack(rest);
    setRedoStack(nextRedo);
    setTargetDuplicateTxIds([]);
    setAppState(bumpedUndoState);
  }, [getBusinessPayloadSignature]);

  const handleRedo = useCallback(() => {
    const currentRedo = redoStackRef.current;
    if (currentRedo.length === 0) return;
    if (!guardEdit()) return;
    const [latest, ...rest] = currentRedo;
    const currentSnap = appStateRef.current;
    if ((currentSnap.version || 1) > maxKnownVersionRef.current) {
      maxKnownVersionRef.current = currentSnap.version || 1;
    }
    const nextUndo = [{ state: currentSnap, label: latest.label }, ...undoStackRef.current].slice(
      0,
      30
    );
    // Blocco 1.6: Bump redone state to maxKnownVersion + 1
    const bumpedRedoState = bumpStateVersion(
      latest.state,
      googleUserEmailRef.current,
      maxKnownVersionRef.current
    );
    maxKnownVersionRef.current = Math.max(
      maxKnownVersionRef.current,
      bumpedRedoState.version || 1
    );
    lastBusinessSignatureRef.current = getBusinessPayloadSignature(bumpedRedoState);
    redoStackRef.current = rest;
    undoStackRef.current = nextUndo;
    appStateRef.current = bumpedRedoState;
    setRedoStack(rest);
    setUndoStack(nextUndo);
    setTargetDuplicateTxIds([]);
    setAppState(bumpedRedoState);
  }, [getBusinessPayloadSignature]);

  // Global keyboard shortcuts: Ctrl+Z / Cmd+Z for Undo, Ctrl+Y / Cmd+Shift+Z for Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoStack.length, redoStack.length, handleUndo, handleRedo]);

  // --- Handlers for Cash Transactions & Funds ---
  const handleAddTransaction = (newTx: Omit<CashTransaction, 'id'>): CashTransaction | undefined => {
    const id = newId('tx');
    const tx: CashTransaction = { id, ...newTx };
    // Test ONLY this newly added movement against existing movements
    setTargetDuplicateTxIds([id]);
    const applied = applyAction('Aggiunta movimento cassa', (prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
    }));
    // Rifiutata (Drive non caricato, sola lettura): niente movimento da restituire (redesign 2b-2a).
    if (!applied) return undefined;
    const current = appStateRef.current;
    const foundForNew = detectDuplicatesForNewTransactions(
      [id],
      current.transactions,
      current.members,
      current.staff,
      DUPLICATE_WINDOW_DAYS,
      current.profile.ignoredDuplicateSignatures || [],
      current.profile.duplicateDetectionMode || 'strict'
    );
    if (foundForNew.length > 0) {
      setIsDuplicatesModalOpen(true);
    }
    return tx;
  };

  /** Redesign 2b-2c: `false` se l'app rifiuta la modifica (il pannello resta aperto). */
  const handleUpdateTransaction = (updatedTx: CashTransaction): boolean =>
    applyAction('Modifica movimento cassa', (prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === updatedTx.id ? updatedTx : t)),
    }));

  /** Redesign 2b-2c: restituisce ciò che serve ad Annulla, o `null` se non è stato eliminato niente. */
  const handleDeleteTransaction = (id: string): TransactionRemoval[] | null => {
    const removals = captureTransactionRemovals(appStateRef.current, [id]);
    setTargetDuplicateTxIds((prev) => prev.filter((item) => item !== id));
    const applied = applyAction('Eliminazione movimento cassa', (prev) =>
      deleteTransactionsFromState(prev, [id])
    );
    return applied && removals.length > 0 ? removals : null;
  };

  const handleDeleteMultipleTransactions = (ids: string[]): TransactionRemoval[] | null => {
    if (ids.length === 0) return null;
    const removals = captureTransactionRemovals(appStateRef.current, ids);
    triggerPreActionDriveBackup('pre-bulk-delete');
    const idSet = new Set(ids);
    setTargetDuplicateTxIds((prev) => prev.filter((item) => !idSet.has(item)));
    const applied = applyAction(`Eliminazione ${ids.length} movimenti`, (prev) =>
      deleteTransactionsFromState(prev, ids)
    );
    return applied && removals.length > 0 ? removals : null;
  };

  // Redesign 2b-2d: i movimenti "nuovi" eliminati dalla finestra dei duplicati. Se si annulla l'eliminazione
  // tornano tra quelli da controllare, così il loro gruppo ricompare nella finestra.
  const deletedDuplicateTargets = useRef<Set<string>>(new Set());
  const handleDeleteDuplicates = (ids: string[]): TransactionRemoval[] | null => {
    const wereTargets = targetDuplicateTxIds.filter((id) => ids.includes(id));
    const removals = handleDeleteMultipleTransactions(ids);
    if (removals) wereTargets.forEach((id) => deletedDuplicateTargets.current.add(id));
    return removals;
  };
  const handleRestoreDuplicates = (removals: TransactionRemoval[]): boolean => {
    if (!handleRestoreTransactions(removals)) return false;
    const back = removals.map((r) => r.transaction.id).filter((id) => deletedDuplicateTargets.current.has(id));
    back.forEach((id) => deletedDuplicateTargets.current.delete(id));
    if (back.length > 0) setTargetDuplicateTxIds((prev) => [...prev, ...back.filter((id) => !prev.includes(id))]);
    return true;
  };

  /** Annulla dell'eliminazione: rimette i movimenti e i collegamenti delle ricevute. */
  const handleRestoreTransactions = (removals: TransactionRemoval[]): boolean =>
    applyAction(
      removals.length === 1 ? 'Ripristino movimento cassa' : `Ripristino ${removals.length} movimenti`,
      (prev) => restoreTransactionRemovals(prev, removals)
    );

  const handleImportTransactions = (
    txs: CashTransaction[],
    mode: 'append' | 'replace',
    newFunds?: { initialFund: number; initialFundBank: number; initialFundCash: number }
  ) => {
    const label =
      txs.length === 0 && mode === 'replace'
        ? 'Azzeramento cassa'
        : `Importazione ${txs.length} movimenti`;

    const executeImport = () => {
      const importedIds = txs.map((t) => t.id);
      // Run duplicate check once on the newly imported dataset
      setTargetDuplicateTxIds(importedIds);
      applyAction(label, (prev) => ({
        ...prev,
        transactions: mode === 'replace' ? txs : [...txs, ...prev.transactions],
        ...(newFunds
          ? {
              initialFund: newFunds.initialFund,
              initialFundBank: newFunds.initialFundBank,
              initialFundCash: newFunds.initialFundCash,
            }
          : {}),
      }));
      const current = appStateRef.current;
      const foundOnImport = detectDuplicatesForNewTransactions(
        importedIds,
        current.transactions,
        current.members,
        current.staff,
        DUPLICATE_WINDOW_DAYS,
        current.profile.ignoredDuplicateSignatures || [],
        current.profile.duplicateDetectionMode || 'strict'
      );
      if (foundOnImport.length > 0) {
        setIsDuplicatesModalOpen(true);
      }
    };

    if (mode === 'replace') {
      void runWithGuaranteedPreActionBackup('pre-import', label, executeImport);
    } else {
      triggerPreActionDriveBackup('pre-import');
      executeImport();
    }
  };

  // Redesign 2b-2b: fondo, PayPal e conti in un solo passo, così "Annulla" rimette tutto insieme.
  const handleSaveFunds = (funds: FundValues): boolean =>
    applyAction('Modifica fondo iniziale e conti', (prev) => ({
      ...prev,
      initialFund: funds.initialFund,
      initialFundBank: funds.initialFundBank,
      initialFundCash: funds.initialFundCash,
      profile: {
        ...prev.profile,
        initialFundPaypal: funds.initialFundPaypal,
        customPaymentAccounts: funds.customPaymentAccounts,
        initialFundMismatchNotice: undefined,
      },
    }));

  // --- Handlers for Recurring Expenses (Spese Ricorrenti) ---
  // Redesign 2b-2d: ogni funzione restituisce ciò che serve ad "Annulla", o null se l'app rifiuta la modifica.
  const handleAddRecurringExpense = (
    newPlan: Omit<RecurringExpensePlan, 'id'>,
    autoGenerateCurrentYearTransactions: boolean
  ): { plan: RecurringExpensePlan; transactions: CashTransaction[] } | null => {
    const planId = newId('rec');
    const fullPlan: RecurringExpensePlan = { id: planId, ...newPlan };
    const activeYear = appStateRef.current.profile.activeYear;

    let generatedTransactions: CashTransaction[] = [];
    if (autoGenerateCurrentYearTransactions) {
      const occurrences = generateScheduledOccurrencesForPlan(fullPlan, activeYear);
      const filteredOccurrences =
        fullPlan.durationMode === 'numero_rate'
          ? occurrences
          : occurrences.filter((occ) => occ.date.startsWith(String(activeYear)));
      generatedTransactions = filteredOccurrences.map((occ) => ({
        id: newId('tx-rec'),
        ...buildTransactionFromOccurrence(fullPlan, occ),
      }));
    }

    const applied = applyAction('Aggiunta spesa ricorrente', (prev) => ({
      ...prev,
      recurringExpenses: [fullPlan, ...(prev.recurringExpenses || [])],
      transactions: [...generatedTransactions, ...prev.transactions],
    }));
    return applied ? { plan: fullPlan, transactions: generatedTransactions } : null;
  };

  /** Toglie il piano; con `transactionIds` anche quei movimenti (Annulla di un piano appena creato). */
  const handleDeleteRecurringExpense = (id: string, transactionIds: string[] = []): RecurringRemoval | null => {
    const removal = captureRecurringRemoval(appStateRef.current, id, transactionIds);
    if (!removal) return null;
    const label = transactionIds.length > 0 ? 'Annullata spesa ricorrente' : 'Rimozione spesa ricorrente';
    const applied = applyAction(label, (prev) => removeRecurringFromState(prev, id, transactionIds));
    return applied ? removal : null;
  };

  const handleRestoreRecurringExpense = (removal: RecurringRemoval): boolean =>
    applyAction('Ripristino spesa ricorrente', (prev) => restoreRecurringRemoval(prev, removal));

  const handleRegisterRecurringOccurrences = (
    newTransactions: Omit<CashTransaction, 'id'>[]
  ): CashTransaction[] | null => {
    if (newTransactions.length === 0) return null;
    const txsWithId: CashTransaction[] = newTransactions.map((tx) => ({
      id: newId('tx-rec'),
      ...tx,
    }));
    const applied = applyAction(`Contabilizzazione ${newTransactions.length} rate`, (prev) => ({
      ...prev,
      transactions: [...txsWithId, ...prev.transactions],
    }));
    return applied ? txsWithId : null;
  };

  // --- Handlers for Members ---
  const handleAddMember = (newMember: Omit<Member, 'id'>): Member => {
    const id = newId('m');
    const member: Member = { id, ...newMember };
    applyAction('Aggiunta socio', (prev) => ({
      ...prev,
      members: [member, ...prev.members],
    }));
    return member;
  };

  const handleImportMembers = (imported: Member[], mode: 'append' | 'replace') => {
    const label = `Importazione ${imported.length} soci`;
    const executeImport = () => {
      applyAction(label, (prev) => ({
        ...prev,
        members: mode === 'replace' ? imported : [...imported, ...prev.members],
      }));
    };
    if (mode === 'replace') {
      void runWithGuaranteedPreActionBackup('pre-import', label, executeImport);
    } else {
      triggerPreActionDriveBackup('pre-import');
      executeImport();
    }
  };

  const handleUpdateMember = (updated: Member) => {
    applyAction('Modifica socio', (prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
    }));
  };

  // Pacchetto D-7: modifica di un socio a partire dalla versione più recente (serve agli «Annulla» mirati).
  const handleChangeMember = (label: string, id: string, update: (member: Member) => Member) => {
    applyAction(label, (prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === id ? update(m) : m)),
    }));
  };

  const handleDeleteMember = (id: string) => {
    // Redesign 2b-5b: eliminazione subito, con "Annulla" per 5 secondi che rimette il socio e
    // i collegamenti di movimenti, iscrizioni, ordini e ricevute (non l'Annulla globale).
    const removal = captureMemberRemoval(appStateRef.current, id);
    const applied = applyAction('Eliminazione socio', (prev) => deleteMemberFromState(prev, id));
    if (!applied || !removal) return;
    toast.show({
      message: t('members.panel.deleted', { name: removal.member.childName }),
      tone: 'success',
      undo: () => {
        applyAction('Ripristino socio', (prev) => restoreMemberRemoval(prev, removal));
      },
    });
  };

  // --- Handlers for Events & Bookings ---
  const handleAddEvent = (newEv: Omit<EventItem, 'id'>) => {
    const id = newId('ev');
    applyAction('Nuovo evento', (prev) => ({
      ...prev,
      events: [...prev.events, { id, ...newEv }],
    }));
  };

  const handleUpdateEvent = (updatedEv: EventItem) => {
    applyAction('Modifica evento', (prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === updatedEv.id ? keepFormResponseIds(e, updatedEv) : e)),
      bookings: prev.bookings.map((b) =>
        b.eventId === updatedEv.id ? { ...b, eventName: updatedEv.name } : b
      ),
    }));
  };

  const handleDeleteEvent = (eventId: string) => {
    applyAction('Eliminazione evento', (prev) => deleteEventFromState(prev, eventId));
  };

  const handleAddBooking = (newBooking: Omit<EventBooking, 'id'>): EventBooking => {
    const id = newId('bk');
    const booking: EventBooking = { id, ...newBooking };
    applyAction('Nuova iscrizione evento', (prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
    }));
    return booking;
  };

  // Patch D-1 (C-2): iscrizioni dalle risposte del Modulo Google (automatica e "Sincronizza risposte").
  const handleImportFormResponses = (eventId: string, rows: FormResponseRow[]): FormImportResult | null => {
    const out: { result: FormImportResult | null } = { result: null };
    applyAction('Iscrizioni dal Modulo Google', (prev) => {
      out.result = importFormResponses(prev, eventId, rows);
      return out.result.state;
    });
    return out.result;
  };

  const handleUpdateBooking = (updated: EventBooking) => {
    applyAction('Modifica iscrizione evento', (prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === updated.id ? updated : b)),
    }));
  };

  const handleDeleteBooking = (
    bookingId: string,
    alsoDeleteLinkedTransactions: boolean = false
  ) => {
    // Redesign 2b-1b: ritiro subito, con "Annulla" per 5 secondi che rimette esattamente
    // iscrizione, movimenti e collegamenti delle ricevute (non l'Annulla globale).
    const removal = captureBookingRemoval(appStateRef.current, bookingId);
    const applied = applyAction('Eliminazione iscrizione evento', (prev) =>
      deleteBookingFromState(prev, bookingId, alsoDeleteLinkedTransactions)
    );
    if (!applied || !removal) return;
    toast.show({
      message: t('events.withdraw.done', { name: removal.booking.childName }),
      tone: 'success',
      undo: () => {
        applyAction('Ripristino iscrizione evento', (prev) => restoreBookingRemoval(prev, removal));
      },
    });
  };

  // Redesign 2b-1d: scollegare o eliminare un costo / compenso dell'evento, subito e con "Annulla"
  // per 5 secondi che rimette solo quel movimento o solo il suo collegamento all'evento.
  const handleRemoveEventTransaction = (txId: string, mode: 'unlink' | 'delete') => {
    const state = appStateRef.current;
    const tx = state.transactions.find((x) => x.id === txId);
    if (!tx) return;
    const worker = tx.staffId ? state.staff.find((w) => w.id === tx.staffId) : undefined;
    if (mode === 'unlink') {
      const eventId = tx.relatedEventId;
      const applied = applyAction('Scollega costo dall\'evento', (prev) => ({
        ...prev,
        transactions: prev.transactions.map((x) => (x.id === txId ? { ...x, relatedEventId: undefined } : x)),
      }));
      if (!applied || !eventId) return;
      toast.show({
        message: t('events.report.costs.unlinked', { name: tx.description }),
        tone: 'success',
        undo: () => {
          applyAction('Ricollega costo all\'evento', (prev) => ({
            ...prev,
            transactions: prev.transactions.map((x) =>
              x.id === txId && !x.relatedEventId ? { ...x, relatedEventId: eventId } : x
            ),
          }));
        },
      });
      return;
    }
    const removal = captureTransactionRemoval(state, txId);
    setTargetDuplicateTxIds((prev) => prev.filter((item) => item !== txId));
    const applied = applyAction('Eliminazione movimento cassa', (prev) => deleteTransactionsFromState(prev, [txId]));
    if (!applied || !removal) return;
    toast.show({
      message: worker
        ? t('events.report.staff.removed', { name: worker.name })
        : t('events.report.costs.removed', { name: tx.description }),
      tone: 'success',
      undo: () => {
        applyAction('Ripristino movimento cassa', (prev) => restoreTransactionRemoval(prev, removal));
      },
    });
  };

  // --- Handlers for Grants (Bandi & Progetti) ---
  const handleAddGrant = (newGrant: Omit<GrantItem, 'id'>) => {
    const id = newId('gr');
    applyAction('Nuovo bando', (prev) => ({
      ...prev,
      grants: [{ id, ...newGrant }, ...prev.grants],
    }));
  };

  const handleUpdateGrant = (updatedGrant: GrantItem) => {
    applyAction('Modifica bando', (prev) => ({
      ...prev,
      grants: prev.grants.map((g) => (g.id === updatedGrant.id ? updatedGrant : g)),
    }));
  };

  const handleDeleteGrant = (grantId: string) => {
    applyAction('Eliminazione bando', (prev) => ({
      ...prev,
      grants: prev.grants.filter((g) => g.id !== grantId),
    }));
  };

  const handleRestoreGrant = (grant: GrantItem, index: number) => {
    applyAction('Ripristino bando', (prev) => restoreGrant(prev, grant, index));
  };

  // --- Handlers for Gadgets & Gadget Orders ---
  const handleAddGadgetItem = (item: Omit<GadgetItem, 'id'>) => {
    const id = newId('gd');
    applyAction('Nuovo articolo gadget', (prev) => ({
      ...prev,
      gadgets: [...prev.gadgets, { id, ...item }],
    }));
  };

  const handleUpdateGadgetItem = (item: GadgetItem) => {
    applyAction('Modifica articolo gadget', (prev) => ({
      ...prev,
      gadgets: prev.gadgets.map((g) => (g.id === item.id ? item : g)),
    }));
  };

  // Pacchetto D-1: eliminazione subito, con "Annulla" che rimette l'articolo nella sua posizione.
  // Gli ordini hanno il proprio nome dell'articolo e non cambiano.
  const handleDeleteGadgetItem = (id: string) => {
    const index = appStateRef.current.gadgets.findIndex((g) => g.id === id);
    const removed = appStateRef.current.gadgets[index];
    if (!removed) return;
    const applied = applyAction('Eliminazione articolo gadget', (prev) => ({
      ...prev,
      gadgets: prev.gadgets.filter((g) => g.id !== id),
    }));
    if (!applied) return;
    toast.show({
      message: t('gadgets.item.deleted', { name: removed.name }),
      tone: 'success',
      undo: () => {
        applyAction('Ripristino articolo gadget', (prev) => {
          if (prev.gadgets.some((g) => g.id === id)) return prev;
          const next = [...prev.gadgets];
          next.splice(Math.min(index, next.length), 0, removed);
          return { ...prev, gadgets: next };
        });
      },
    });
  };

  const handleAddGadgetOrder = (
    order: Omit<GadgetOrder, 'id'>,
    registerInCashFlow: boolean
  ) => {
    const id = newId('go');
    const fullOrder: GadgetOrder = { id, ...order };

    applyAction('Nuova prenotazione gadget', (prev) => {
      const nextTransactions =
        registerInCashFlow && order.isPaid && order.totalPrice > 0
          ? [
              {
                id: newId('tx-gd'),
                date: order.date,
                category: 'Gadget' as const,
                income: order.totalPrice,
                expense: null,
                method: order.paymentMethod,
                description: `Gadget ${order.gadgetName} (${order.variant}) - ${order.childName}`,
                gadgetOrderId: id,
                memberId: order.memberId || undefined,
                relatedMemberName: order.childName,
              },
              ...prev.transactions,
            ]
          : prev.transactions;

      return {
        ...prev,
        gadgetOrders: [fullOrder, ...prev.gadgetOrders],
        transactions: nextTransactions,
      };
    });
  };

  /** Pacchetto D-4: le spunte si applicano allo stato più recente, non a una copia vecchia dell'ordine. */
  const handleChangeGadgetOrder = (id: string, update: (order: GadgetOrder) => GadgetOrder) => {
    applyAction('Modifica ordine gadget', (prev) => ({
      ...prev,
      gadgetOrders: prev.gadgetOrders.map((o) => (o.id === id ? update(o) : o)),
    }));
  };

  // Pacchetto D-4: eliminazione subito, con "Annulla" che rimette l'ordine al suo posto
  // e ricollega i movimenti di Cassa e le ricevute che erano suoi.
  const handleDeleteGadgetOrder = (id: string) => {
    const index = appStateRef.current.gadgetOrders.findIndex((o) => o.id === id);
    const removed = appStateRef.current.gadgetOrders[index];
    if (!removed) return;
    const links = linkedToOrder(appStateRef.current, id);
    const applied = applyAction('Eliminazione ordine gadget', (prev) => deleteGadgetOrderFromState(prev, id));
    if (!applied) return;
    toast.show({
      message: t('gadgets.toast.deleted', { child: removed.childName }),
      tone: 'success',
      undo: () => {
        applyAction('Ripristino ordine gadget', (prev) => restoreGadgetOrder(prev, removed, index, links));
      },
    });
  };

  const handleImportGadgetOrders = (orders: GadgetOrder[]) => {
    applyAction(`Importazione ${orders.length} ordini gadget`, (prev) => ({
      ...prev,
      gadgetOrders: [...orders, ...prev.gadgetOrders],
    }));
  };

  // --- Handlers for Governance Roles & Assemblies ---
  const handleAddRole = (role: Omit<AssociationRole, 'id'>) => {
    const id = newId('role');
    applyAction('Nuova carica sociale', (prev) => ({
      ...prev,
      roles: [...prev.roles, { id, ...role }],
    }));
  };

  const handleUpdateRole = (updated: AssociationRole) => {
    applyAction('Modifica carica sociale', (prev) => ({
      ...prev,
      roles: prev.roles.map((r) => (r.id === updated.id ? updated : r)),
    }));
  };

  const handleDeleteRole = (id: string) => {
    applyAction('Eliminazione carica sociale', (prev) => ({
      ...prev,
      roles: prev.roles.filter((r) => r.id !== id),
    }));
  };

  // Redesign 2b-10: «Annulla» dopo l'eliminazione di una carica.
  const handleRestoreRole = (role: AssociationRole, index: number) => {
    applyAction('Ripristino carica sociale', (prev) => restoreRole(prev, role, index));
  };

  const handleAddAssembly = (asm: Omit<AssemblyMeeting, 'id'>) => {
    const id = newId('asm');
    applyAction('Nuova assemblea', (prev) => ({
      ...prev,
      assemblies: [
        { id, ...asm },
        ...prev.assemblies,
      ],
    }));
  };

  const handleUpdateAssembly = (updated: AssemblyMeeting) => {
    applyAction('Modifica assemblea', (prev) => ({
      ...prev,
      assemblies: prev.assemblies.map((a) => (a.id === updated.id ? updated : a)),
    }));
  };

  // --- Handlers for Staff ---
  const handleAddStaffMember = (newStaff: StaffMember) => {
    applyAction('Nuovo collaboratore staff', (prev) => ({
      ...prev,
      staff: [...prev.staff, newStaff],
    }));
  };

  const handleUpdateStaffMember = (updatedStaff: StaffMember) => {
    applyAction(`Aggiornamento collaboratore ${updatedStaff.name}`, (prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === updatedStaff.id ? updatedStaff : s)),
    }));
  };

  const handleDeleteStaffMember = (id: string) => {
    applyAction('Eliminazione collaboratore staff', (prev) =>
      deleteStaffMemberFromState(prev, id)
    );
  };

  // Redesign 2b-9: «Annulla» dopo l'eliminazione di un collaboratore.
  const handleRestoreStaffMember = (member: StaffMember, index: number, txIds: string[]) => {
    applyAction('Ripristino collaboratore staff', (prev) => restoreStaffMember(prev, member, index, txIds));
  };

  const handleLinkLegacyStaffPayments = (
    links: {
      transactionId: string;
      staffId: string;
      staffPaymentKind: 'compenso_sportivo' | 'servizi_guida' | 'progettazione' | 'rimborso_spese';
    }[]
  ) => {
    if (links.length === 0) return;
    const linkMap = new Map(links.map((l) => [l.transactionId, l]));
    applyAction(`Collegamento ${links.length} pagamenti storici staff`, (prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => {
        const matched = linkMap.get(tx.id);
        if (!matched) return tx;
        return {
          ...tx,
          staffId: matched.staffId,
          staffPaymentKind: matched.staffPaymentKind,
        };
      }),
    }));
  };

  // --- Handlers for Profile, Fiscal Year Archiving & Backup ---
  const handleUpdateProfile = (profile: AssociationProfile) => {
    if (!guardEdit()) return;
    setAppState((prev) => {
      const next = { ...prev, profile };
      appStateRef.current = next;
      return next;
    });
  };

  // Redesign 2b-8: modifica del profilo a partire da quello più recente (serve all'«Annulla» delle Scadenze).
  // Pacchetto D-7: `recordUndo: false` per le modifiche continue (cursori, testo) del modello della tessera.
  const handleChangeProfile = (
    label: string,
    update: (profile: AssociationProfile) => AssociationProfile,
    options?: { recordUndo?: boolean },
  ) => {
    applyAction(label, (prev) => ({ ...prev, profile: update(prev.profile) }), options);
  };

  const handleArchiveFiscalYear = async (
    targetNewYear: number
  ): Promise<ArchivedFiscalYear | null> => {
    if (!guardEdit()) return null;
    const currentSnap = appStateRef.current;
    if (countAppStateRecords(currentSnap) > 0) {
      if (googleUserEmailRef.current) {
        try {
          await createDriveBackupSnapshot(currentSnap, 'pre-archive');
        } catch (err) {
          console.warn('Pre-archive Drive backup failed:', err);
          const proceed = window.confirm(
            'Backup non riuscito: vuoi procedere comunque con l\'archiviazione dell\'anno?'
          );
          if (!proceed) return null;
        }
      } else {
        try {
          const safeSlug =
            (currentSnap.profile.name || 'ASD')
              .trim()
              .replace(/[^a-zA-Z0-9_-]+/g, '_')
              .replace(/^_+|_+$/g, '') || 'ASD';
          downloadLocalDatabaseFile(
            `Backup_Automatico_pre-archive_${safeSlug}_${currentSnap.profile.activeYear}_${todayIso()}.json`,
            exportBackupJSON(currentSnap)
          );
        } catch {
          const proceed = window.confirm(
            'Backup non riuscito: vuoi procedere comunque con l\'archiviazione dell\'anno?'
          );
          if (!proceed) return null;
        }
      }
    }

    let archived: ArchivedFiscalYear | null = null;
    applyAction(`Archiviazione anno ${appStateRef.current.profile.activeYear}`, (prev) => {
      const { nextState, archivedRecord } = archiveFiscalYearState(prev, targetNewYear);
      archived = archivedRecord || null;
      const retentionYears = nextState.profile.archiveHealthDataRetentionYears ?? 0;
      if (retentionYears > 0 && nextState.archivedYears.length > 0) {
        const { updatedArchives: cleanedArchives } = anonymizeArchivedHealthData(
          nextState.archivedYears,
          retentionYears,
          nextState.profile.activeYear
        );
        return {
          ...nextState,
          archivedYears: cleanedArchives,
        };
      }
      return nextState;
    });
    return archived;
  };

  // Pacchetto D-5: restituisce anche come tornare indietro («Annulla» nel messaggio).
  const handleAnonymizeArchivedHealthData = (minAgeYears: number = 0): { count: number; undo?: () => void } => {
    let totalAnonymized = 0;
    const before = appStateRef.current.archivedYears;
    const applied = applyAction('Anonimizzazione dati sanitari negli archivi storici', (prev) => {
      const { updatedArchives: nextArchives, anonymizedMembersCount } =
        anonymizeArchivedHealthData(
          prev.archivedYears,
          minAgeYears,
          prev.profile.activeYear
        );
      totalAnonymized = anonymizedMembersCount;
      if (anonymizedMembersCount === 0) return prev;
      return {
        ...prev,
        archivedYears: nextArchives,
      };
    });
    if (!applied || totalAnonymized === 0) return { count: 0 };
    return {
      count: totalAnonymized,
      undo: () => {
        applyAction('Annullata anonimizzazione dati sanitari', (prev) => ({ ...prev, archivedYears: before }));
      },
    };
  };

  const handleUpdateArchivedYear = (updatedArch: ArchivedFiscalYear) => {
    applyAction(`Aggiornamento archivio anno ${updatedArch.year}`, (prev) => ({
      ...prev,
      archivedYears: prev.archivedYears.map((a) =>
        a.id === updatedArch.id || a.year === updatedArch.year ? updatedArch : a
      ),
    }));
  };

  // Pacchetto D-6: ripristino da un file .json, subito (dopo la copia pre-overwrite) e con «Annulla».
  const handleRestoreFromFile = (restored: AppState, fileName: string) => {
    void runWithGuaranteedPreActionBackup('pre-overwrite', 'Ripristino backup', () => {
      const before = appStateRef.current;
      if (!applyAction('Ripristino backup', () => restored)) return;
      toast.show({
        message: t('settings.importExport.restore.done', { name: fileName }),
        tone: 'success',
        undo: () => {
          applyAction('Annullato ripristino backup', () => before);
        },
      });
    });
  };

  // Pacchetto D-6: importazione da un foglio Google; «Annulla» toglie solo le righe importate.
  const handleImportFromSheet = (
    target: 'soci' | 'cassa',
    items: Member[] | CashTransaction[],
    source: { title: string; tab: string; url: string },
  ) => {
    const ids = new Set(items.map((i) => i.id));
    if (target === 'soci') handleImportMembers(items as Member[], 'append');
    else handleImportTransactions(items as CashTransaction[], 'append');
    const message =
      target === 'soci'
        ? t('settings.importExport.sheet.importedMembers', { title: source.title, tab: source.tab, count: items.length })
        : t('settings.importExport.sheet.importedTransactions', {
            title: source.title,
            tab: source.tab,
            count: items.length,
          });
    toast.show({
      message,
      tone: 'success',
      undo: () => {
        applyAction('Annullata importazione dal foglio Google', (prev) =>
          target === 'soci'
            ? { ...prev, members: prev.members.filter((m) => !ids.has(m.id)) }
            : { ...prev, transactions: prev.transactions.filter((tx) => !ids.has(tx.id)) },
        );
      },
      action: {
        label: t('settings.importExport.sheet.openSource'),
        onSelect: () => window.open(source.url, '_blank', 'noopener,noreferrer'),
      },
    });
  };

  // Pacchetto D-5: ripristino di un punto di Drive, subito (dopo la copia pre-overwrite) e con «Annulla».
  const handleRestoreDrivePoint = (restored: AppState, when: string) => {
    void runWithGuaranteedPreActionBackup('pre-overwrite', 'Ripristino backup', () => {
      const before = appStateRef.current;
      if (!applyAction('Ripristino backup', () => restored)) return;
      toast.show({
        message: t('settings.drive.restored', { when }),
        tone: 'success',
        undo: () => {
          applyAction('Annullato ripristino backup', () => before);
        },
      });
    });
  };

  const handleResetToDefaults = () => {
    void runWithGuaranteedPreActionBackup('pre-overwrite', 'Reset gestionale', () => {
      const empty2027 = resetToEmpty2027(googleUserEmail);
      allowEmptyOverwriteRef.current = applyAction('Reset gestionale', () => empty2027);
    });
  };

  // Quick navigation helpers for receipts
  const openReceiptForMember = (member: Member) => {
    setReceiptModal({
      isOpen: true,
      member,
    });
  };

  const openReceiptForBooking = (booking: EventBooking, member?: Member) => {
    const resolvedMember =
      member ||
      (booking.memberId
        ? appState.members.find((m) => m.id === booking.memberId)
        : undefined);
    setReceiptModal({
      isOpen: true,
      booking,
      member: resolvedMember,
    });
  };

  const openReceiptForTransaction = (transaction: CashTransaction) => {
    const resolvedBooking = transaction.bookingId
      ? appState.bookings.find((b) => b.id === transaction.bookingId)
      : undefined;
    const resolvedGadgetOrder = transaction.gadgetOrderId
      ? appState.gadgetOrders.find((g) => g.id === transaction.gadgetOrderId)
      : undefined;
    const targetMemberId =
      transaction.memberId || resolvedBooking?.memberId || resolvedGadgetOrder?.memberId;
    const resolvedMember = targetMemberId
      ? appState.members.find((m) => m.id === targetMemberId)
      : undefined;
    const matchedReceipt = findExistingReceiptForContext(appState.receipts, {
      receiptId: transaction.receiptId,
      transactionId: transaction.id,
      bookingId: transaction.bookingId,
      gadgetOrderId: transaction.gadgetOrderId,
    });
    setReceiptModal({
      isOpen: true,
      transaction,
      booking: resolvedBooking,
      gadgetOrder: resolvedGadgetOrder,
      member: resolvedMember,
      existingReceipt: matchedReceipt || null,
    });
  };

  const openReceiptForGadget = (gadgetOrder: GadgetOrder, member?: Member) => {
    const resolvedMember =
      member ||
      (gadgetOrder.memberId
        ? appState.members.find((m) => m.id === gadgetOrder.memberId)
        : undefined);
    setReceiptModal({
      isOpen: true,
      gadgetOrder,
      member: resolvedMember,
    });
  };

  // --- Handlers for Progressive Receipt Registry (Phase 3 & Phase 4.1) ---
  const handleIssueReceipt = (issued: IssuedReceipt) => {
    applyAction(`Emissione ricevuta N° ${issued.number}`, (prev) => {
      const currentReceipts = Array.isArray(prev.receipts) ? prev.receipts : [];
      const existingIndex = currentReceipts.findIndex((r) => r.id === issued.id);
      const nextReceipts =
        existingIndex >= 0
          ? currentReceipts.map((r, idx) => (idx === existingIndex ? issued : r))
          : [issued, ...currentReceipts];

      const nextTransactions = issued.transactionId
        ? prev.transactions.map((t) =>
            t.id === issued.transactionId ? { ...t, receiptId: issued.id } : t
          )
        : prev.transactions;

      return {
        ...prev,
        receipts: nextReceipts,
        transactions: nextTransactions,
      };
    });
  };

  // Pacchetto D-7: dopo l'invio della ricevuta con Gmail, solo il segno «email inviata» sull'iscrizione o
  // sull'ordine più recenti (prima si riscriveva tutta la copia aperta nella finestra).
  const handleMarkReceiptEmailSent = (target: { bookingId?: string; gadgetOrderId?: string }) => {
    const sentAt = new Date().toISOString();
    applyAction('Email della ricevuta inviata', (prev) => ({
      ...prev,
      bookings: target.bookingId
        ? prev.bookings.map((b) => (b.id === target.bookingId ? { ...b, confirmationEmailSent: true } : b))
        : prev.bookings,
      gadgetOrders: target.gadgetOrderId
        ? prev.gadgetOrders.map((o) =>
            o.id === target.gadgetOrderId ? { ...o, confirmationEmailSent: true, confirmationEmailSentAt: sentAt } : o
          )
        : prev.gadgetOrders,
    }));
  };

  // Aggiornamento automatico in background (fine caricamento PDF su Drive): tocca solo il
  // collegamento al file e non crea un passo di "Annulla", così non sovrascrive annullamenti
  // o modifiche fatte nel frattempo.
  const handleUpdateReceiptDriveLink = (receiptId: string, driveFileId: string, driveUrl?: string) => {
    applyAction(
      'Collegamento PDF ricevuta su Drive',
      (prev) => {
        const currentReceipts = Array.isArray(prev.receipts) ? prev.receipts : [];
        const target = currentReceipts.find((r) => r.id === receiptId);
        if (!target || (target.driveFileId === driveFileId && target.driveUrl === driveUrl)) return prev;
        return {
          ...prev,
          receipts: currentReceipts.map((r) => (r.id === receiptId ? { ...r, driveFileId, driveUrl } : r)),
        };
      },
      { recordUndo: false }
    );
  };

  const handleCancelReceipt = (receiptId: string, cancelReason: string) => {
    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) return;
    const target = (appStateRef.current.receipts || []).find((r) => r.id === receiptId);
    applyAction(`Annullamento ricevuta N° ${target?.number || receiptId}`, (prev) => ({
      ...prev,
      receipts: (prev.receipts || []).map((r) =>
        r.id === receiptId
          ? {
              ...r,
              status: 'annullata',
              cancelReason: trimmedReason,
              cancelledAt: new Date().toISOString(),
            }
          : r
      ),
    }));
  };

  // Redesign 2b-7: "Annulla" dopo l'annullamento dal registro. Tocca solo lo stato, così non perde
  // il collegamento al PDF su Drive arrivato nel frattempo.
  const handleRestoreReceipt = (receiptId: string) => {
    applyAction('Ripristino ricevuta', (prev) => ({
      ...prev,
      receipts: (prev.receipts || []).map((r) => {
        if (r.id !== receiptId || r.status !== 'annullata') return r;
        const { cancelReason: _reason, cancelledAt: _at, ...rest } = r;
        return { ...rest, status: 'emessa' };
      }),
    }));
  };

  const handleReopenReceiptFromRegistry = (
    receipt: IssuedReceipt,
    openGmailPanel: boolean = false
  ) => {
    const matchedMember = receipt.memberId
      ? appState.members.find((m) => m.id === receipt.memberId)
      : undefined;
    const matchedBooking = receipt.bookingId
      ? appState.bookings.find((b) => b.id === receipt.bookingId)
      : undefined;
    const matchedTx = receipt.transactionId
      ? appState.transactions.find((t) => t.id === receipt.transactionId)
      : undefined;

    setReceiptModal({
      isOpen: true,
      member: matchedMember,
      booking: matchedBooking,
      transaction: matchedTx,
      existingReceipt: receipt,
      initialOpenGmailPanel: openGmailPanel,
    });
  };

  useFormAutoImport({
    enabled: !!googleUserEmail && isDriveReady && tabRole === 'writer',
    events: appState.events,
    sectionId: activeSectionId,
    fetchRows: async (formId) => (await fetchGoogleFormResponses(formId)).responses,
    // Senza avvisi: se la scheda è in sola lettura o Drive non è pronto, semplicemente non importa.
    apply: (eventId, rows) => {
      // Mentre l'app applica i dati appena arrivati da Drive una modifica non verrebbe salvata: si riprova dopo.
      if (isReadOnlyTab() || isEditingBlocked() || !googleUserEmailRef.current || isHydratingFromDriveRef.current) return 0;
      return handleImportFormResponses(eventId, rows)?.added.length ?? 0;
    },
    onDone: (results) => {
      const total = results.reduce((sum, r) => sum + r.added, 0);
      const names = results
        .map((r) => appStateRef.current.events.find((e) => e.id === r.eventId)?.name)
        .filter(Boolean)
        .join(', ');
      toast.show({ message: tPlural('events.formImport.done', total, { events: names }), tone: 'success' });
    },
  });

  if (standaloneLegalRoute) {
    return (
      <LegalPagesView
        page={standaloneLegalRoute}
        isStandalonePage={true}
        onSwitchPage={(nextPage) => {
          try {
            window.history.pushState({}, '', `/${nextPage}`);
          } catch {
            // ignore pushState error in restricted iframe
          }
          setStandaloneLegalRoute(nextPage);
        }}
        onClose={() => {
          try {
            window.history.pushState({}, '', '/');
          } catch {
            // ignore pushState error in restricted iframe
          }
          setStandaloneLegalRoute(null);
        }}
      />
    );
  }

  const activeSection = getSection(activeSectionId);
  const view = activeSection.view;

  /** Cambio pagina normale: chiude menu, guida e menu dell'anno; il modulo "nuovo movimento" non si riapre. */
  const navigateToSection = (id: SectionId) => {
    setActiveSectionId(id);
    setIsNavMenuOpen(false);
    setIsGuidePanelOpen(false);
    setIsYearPickerOpen(false);
    setPageRequest((prev) => (prev.armed ? { ...prev, armed: false } : prev));
  };

  /** Le pagine di prima chiedono ancora una scheda (es. 'backup'): si traduce nella sezione giusta. */
  const navigateLegacyTab = (tab: NavTab) => navigateToSection(sectionForLegacyTab(tab));

  /** Comandi delle azioni della ricerca e di "+ Incasso" (dopo navigateToSection). */
  // Pacchetto D-4: prima c'era un elenco fisso di comandi e quelli aggiunti dopo Eventi
  // (Ricevute, Scadenze, Collaboratori, Assemblee, Bandi) cambiavano solo pagina.
  // Ora ogni comando arriva alla pagina, tranne il menu dell'anno che sta nella testata.
  const runIntent = (intent: AppIntent) => {
    if (intent === 'open-year-picker') {
      setIsYearPickerOpen(true);
      // Sul telefono il menu dell'anno sta in cima al menu.
      if (!isDesktop) setIsNavMenuOpen(true);
      return;
    }
    if (intent === 'open-setup-wizard') {
      setIsOnboardingWizardOpen(true);
      return;
    }
    setPageRequest((prev) => ({ intent, seq: prev.seq + 1, armed: true }));
  };

  return (
    <div className="flex h-screen bg-slate-100 text-slate-900 overflow-hidden font-sans selection:bg-emerald-100 selection:text-emerald-900">
      {/* Hidden input fallback for opening a local PC .json file */}
      <input
        ref={localJsonInputRef}
        type="file"
        accept=".json"
        onChange={handleFallbackLocalFileInput}
        className="hidden"
      />

      <AppShell
        activeSectionId={activeSectionId}
        onNavigate={navigateToSection}
        badges={{
          notifications: notifications.length,
          members: appState.members.length,
          gadgetOrders: appState.gadgetOrders.length,
          grants: appState.grants.length,
        }}
        associationName={appState.profile.name}
        headerControls={
          <HeaderControls
            activeYear={appState.profile.activeYear}
            yearOptions={buildYearOptions(appState.profile.activeYear)}
            onChangeActiveYear={(yr) => handleChangeProfile(`Anno attivo ${yr}`, (p) => ({ ...p, activeYear: yr }))}
            onOpenYearArchive={() => navigateToSection('anno-archivio')}
            yearPickerOpen={isYearPickerOpen}
            onYearPickerOpenChange={setIsYearPickerOpen}
            googleUserEmail={googleUserEmail}
            driveSyncState={driveSyncState}
            lastDriveSavedAt={lastDriveSavedAt}
            onReloadFromDrive={
              googleUserEmail ? () => pullStateFromGoogleDrive(googleUserEmail) : undefined
            }
            onOpenDriveSettings={() => navigateToSection('drive-backup')}
            localFileName={localFileName}
            lastLocalSavedAt={lastLocalSavedAt}
            onConnectLocalFile={handleConnectLocalFile}
            onSaveLocalFile={handleSaveLocalFile}
            canUndo={undoStack.length > 0}
            lastUndoLabel={undoStack[0]?.label || null}
            onUndo={handleUndo}
            canRedo={redoStack.length > 0}
            onRedo={handleRedo}
          />
        }
        accountBox={
          <AccountBox
            googleUserEmail={googleUserEmail}
            driveSyncState={driveSyncState}
            lastDriveSavedAt={lastDriveSavedAt}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleLogout={handleGoogleLogout}
            onReloadFromDrive={
              googleUserEmail ? () => pullStateFromGoogleDrive(googleUserEmail) : undefined
            }
          />
        }
        onQuickIncome={() => {
          navigateToSection('cassa');
          runIntent('new-transaction');
        }}
        onRunIntent={runIntent}
        onOpenGuide={() => setIsGuidePanelOpen(true)}
        onOpenLegalPage={(page) => setModalLegalPage(page)}
        menuOpen={isNavMenuOpen}
        onMenuOpenChange={setIsNavMenuOpen}
      >
          {/* Il manuale completo resta qui; la guida della pagina è nel pannello "?" (GuidePanel). */}
          <PageGuideBanner
            activeTab={activeSection.view === 'deadlines' ? 'dashboard' : activeSection.view}
            onNavigateTab={navigateLegacyTab}
            isExpanded={false}
            onToggleExpanded={() => setIsGuidePanelOpen(true)}
            isFullManualOpen={isFullManualOpen}
            onOpenFullManual={() => setIsFullManualOpen(true)}
            onCloseFullManual={() => setIsFullManualOpen(false)}
          />
          <GuidePanel
            open={isGuidePanelOpen}
            sectionId={activeSectionId}
            view={activeSection.view}
            onClose={() => setIsGuidePanelOpen(false)}
            onOpenFullManual={() => setIsFullManualOpen(true)}
            onRunIntent={runIntent}
          />

          {/* FIX 6: il browser non riesce a salvare i dati sul dispositivo */}
          {localDbWriteFailed && (
            <div
              id="local-db-error-banner"
              role="alert"
              className="no-print mb-4 bg-rose-50 border border-rose-300 rounded-xl px-4 py-3 text-sm text-rose-950"
            >
              <strong>Il browser non riesce a salvare i dati su questo dispositivo.</strong>{' '}
              {googleUserEmail
                ? 'Le modifiche vengono salvate solo su Google Drive.'
                : 'Collega Google Drive o scarica un backup prima di chiudere la pagina.'}
            </div>
          )}

          {/* Banner if remote database was updated from another device and auto-pulled (Blocco 1.1) */}
          {remoteUpdatedNotice && (
            <div
              role="status"
              data-testid="remote-updated-notice"
              className="no-print mb-4 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-950 shadow-2xs"
            >
              <div className="font-semibold">{remoteUpdatedNotice}</div>
              <button
                type="button"
                onClick={() => setRemoteUpdatedNotice(null)}
                className="text-emerald-700 hover:text-emerald-950 font-bold"
              >
                Chiudi
              </button>
            </div>
          )}

          {/* Banner if Google OAuth token expired while editing so user can reconnect in 1 click without losing anything */}
          {driveAuthExpiredNotice && (
            <div className="no-print mb-4 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-950 shadow-2xs">
              <div>
                <strong>Sessione Google Drive scaduta:</strong> i tuoi dati sono salvati al sicuro
                nella memoria locale del browser, ma per aggiornare il file nella cartella{' '}
                <span className="font-mono font-semibold">Gestionale ASD</span> su Google Drive è
                necessario riconnettere l&apos;account.
              </div>
              <button
                type="button"
                onClick={() => handleGoogleSignIn(false)}
                className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg transition-colors shrink-0"
              >
                Riconnetti Google Drive Ora
              </button>
            </div>
          )}

          {/* Global Clickable Alert Banner when potential duplicate movements exist (on tabs other than cashflow which has its own detailed banner) */}
          {duplicateGroups.length > 0 && view !== 'cashflow' && (
            <div
              id="global-duplicate-alert-banner"
              onClick={() => setIsDuplicatesModalOpen(true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setIsDuplicatesModalOpen(true);
              }}
              className="no-print mb-5 bg-amber-50 hover:bg-amber-100/80 border-2 border-amber-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 cursor-pointer transition-all shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-extrabold">
                    Alert Duplicati nel File Cassa ({duplicateGroups.length}{' '}
                    {duplicateGroups.length === 1 ? 'gruppo' : 'gruppi'} ·{' '}
                    {totalExtraDuplicatesCount}{' '}
                    {totalExtraDuplicatesCount === 1 ? 'movimento doppio' : 'movimenti doppi'}):
                  </span>{' '}
                  Rilevati movimenti simili per la stessa persona e stesso importo entro {DUPLICATE_WINDOW_DAYS} giorni (
                  {duplicateGroups
                    .slice(0, 3)
                    .map((g) => `${g.personName} ${formatEuro(g.amount)}`)
                    .join(', ')}
                  ). Clicca per aprire il popup e cancellarli.
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDuplicatesModalOpen(true);
                }}
                className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 self-end sm:self-auto"
              >
                Verifica & Cancella Duplicati
              </button>
            </div>
          )}

          <Suspense
            fallback={
              <div className="p-8 text-center text-xs text-slate-500 font-medium">
                Caricamento sezione...
              </div>
            }
          >
            {view === 'dashboard' && (
              <DashboardView
                transactions={appState.transactions}
                members={appState.members}
                bookings={appState.bookings}
                events={appState.events}
                profile={appState.profile}
                staff={appState.staff}
                receipts={appState.receipts}
                initialFund={appState.initialFund}
                initialFundBank={appState.initialFundBank}
                initialFundCash={appState.initialFundCash}
                googleUserEmail={googleUserEmail}
                localFileName={localFileName}
                onConnectLocalFile={handleConnectLocalFile}
                onSaveLocalFile={handleSaveLocalFile}
                setActiveTab={navigateLegacyTab}
                onOpenReceiptsRegistry={() => navigateToSection('ricevute')}
                onSelectMemberForReceipt={openReceiptForMember}
                exportRequest={pageRequest.armed && pageRequest.intent === 'export-accounting' ? pageRequest.seq : null}
              />
            )}

            {/* Scadenze (redesign 2b-8): pagina convertita. */}
            {view === 'deadlines' && (
              <DeadlinesSection
                profile={appState.profile}
                assemblies={appState.assemblies}
                grants={appState.grants}
                roles={appState.roles}
                onChangeProfile={handleChangeProfile}
                onUpdateAssembly={handleUpdateAssembly}
                onAddGrant={handleAddGrant}
                onOpenTab={navigateLegacyTab}
                onOpenAlerts={() => navigateToSection('oggi')}
                newDeadlineRequest={pageRequest.armed && pageRequest.intent === 'new-deadline' ? pageRequest.seq : null}
              />
            )}

          {view === 'cashflow' && (
            <CashFlowView
              transactions={appState.transactions}
              archivedYears={appState.archivedYears}
              members={appState.members}
              staff={appState.staff}
              events={appState.events}
              profile={appState.profile}
              googleUserEmail={googleUserEmail}
              initialFund={appState.initialFund}
              initialFundBank={appState.initialFundBank}
              initialFundCash={appState.initialFundCash}
              duplicateGroups={duplicateGroups}
              onOpenDuplicatesModal={() => setIsDuplicatesModalOpen(true)}
              recurringExpenses={appState.recurringExpenses}
              onAddRecurringExpense={handleAddRecurringExpense}
              onDeleteRecurringExpense={handleDeleteRecurringExpense}
              onRestoreRecurringExpense={handleRestoreRecurringExpense}
              onRegisterRecurringOccurrences={handleRegisterRecurringOccurrences}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onDeleteMultipleTransactions={handleDeleteMultipleTransactions}
              onRestoreTransactions={handleRestoreTransactions}
              onImportTransactions={handleImportTransactions}
              onSaveFunds={handleSaveFunds}
              onUpdateProfile={handleUpdateProfile}
              onOpenReceiptModalForTransaction={openReceiptForTransaction}
              onNavigateToArchive={() => navigateToSection('anno-archivio')}
              onOpenReceiptsRegistry={() => navigateToSection('ricevute')}
              receiptsCount={(appState.receipts || []).length}
              newTransactionRequest={
                pageRequest.armed && (pageRequest.intent === 'new-transaction' || pageRequest.intent === 'new-expense')
                  ? { kind: pageRequest.intent === 'new-expense' ? 'expense' : 'income', seq: pageRequest.seq }
                  : null
              }
              fundsRequest={pageRequest.armed && pageRequest.intent === 'open-funds' ? pageRequest.seq : null}
              recurringRequest={pageRequest.armed && pageRequest.intent === 'new-recurring' ? pageRequest.seq : null}
            />
          )}

          {view === 'members' && (
            <MembersView
              members={appState.members}
              profile={appState.profile}
              googleUserEmail={googleUserEmail}
              onAddMember={handleAddMember}
              onImportMembers={handleImportMembers}
              onUpdateMember={handleUpdateMember}
              onDeleteMember={handleDeleteMember}
              onUpdateProfile={handleUpdateProfile}
              onAddTransaction={handleAddTransaction}
              onSelectMemberForReceipt={openReceiptForMember}
              memberRequest={
                pageRequest.armed &&
                (pageRequest.intent === 'new-member' ||
                  pageRequest.intent === 'open-members-form' ||
                  pageRequest.intent === 'export-members')
                  ? { intent: pageRequest.intent, seq: pageRequest.seq }
                  : null
              }
              onOpenDigitalCardModal={openDigitalCard}
              onOpenRenewals={() => {
                navigateToSection('tessere');
                runIntent('cards-to-renew');
              }}
            />
          )}

          {view === 'cards' && (
            <CardsView
              members={appState.members}
              bookings={appState.bookings}
              events={appState.events}
              staff={appState.staff}
              transactions={appState.transactions}
              profile={appState.profile}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onAddTransaction={handleAddTransaction}
              onOpenDigitalCardModal={openDigitalCard}
              onSelectMemberForReceipt={openReceiptForMember}
              onNavigateToMembers={() => navigateToSection('soci')}
              cardsRequest={
                pageRequest.armed && pageRequest.intent === 'cards-to-renew'
                  ? { intent: pageRequest.intent, seq: pageRequest.seq }
                  : null
              }
            />
          )}

          {view === 'events' && (
            <EventsView
              openRequest={
                pageRequest.armed && (pageRequest.intent === 'new-event' || pageRequest.intent === 'new-booking')
                  ? { intent: pageRequest.intent, seq: pageRequest.seq }
                  : null
              }
              events={appState.events}
              bookings={appState.bookings}
              members={appState.members}
              staff={appState.staff}
              transactions={appState.transactions}
              profile={appState.profile}
              googleUserEmail={googleUserEmail}
              onAddEvent={handleAddEvent}
              onUpdateEvent={handleUpdateEvent}
              onDeleteEvent={handleDeleteEvent}
              onAddBooking={handleAddBooking}
              onImportFormResponses={handleImportFormResponses}
              onUpdateBooking={handleUpdateBooking}
              onDeleteBooking={handleDeleteBooking}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onAddTransaction={handleAddTransaction}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onRemoveEventTransaction={handleRemoveEventTransaction}
              onUpdateProfile={handleUpdateProfile}
              onOpenReceiptModalForBooking={openReceiptForBooking}
            />
          )}

          {view === 'gadgets' && (
            <GadgetsSection
              gadgets={appState.gadgets}
              gadgetOrders={appState.gadgetOrders}
              members={appState.members}
              profile={appState.profile}
              onAddGadgetItem={handleAddGadgetItem}
              onUpdateGadgetItem={handleUpdateGadgetItem}
              onDeleteGadgetItem={handleDeleteGadgetItem}
              onAddGadgetOrder={handleAddGadgetOrder}
              onChangeGadgetOrder={handleChangeGadgetOrder}
              onDeleteGadgetOrder={handleDeleteGadgetOrder}
              onImportGadgetOrders={handleImportGadgetOrders}
              onOpenReceiptModalForGadget={openReceiptForGadget}
              newOrderRequest={pageRequest.armed && pageRequest.intent === 'new-gadget-order' ? pageRequest.seq : null}
            />
          )}

          {view === 'staff' && (
            <StaffSection
              staff={appState.staff}
              transactions={appState.transactions}
              profile={appState.profile}
              onAddTransaction={handleAddTransaction}
              onAddStaffMember={handleAddStaffMember}
              onUpdateStaffMember={handleUpdateStaffMember}
              onDeleteStaffMember={handleDeleteStaffMember}
              onRestoreStaffMember={handleRestoreStaffMember}
              onLinkLegacyStaffPayments={handleLinkLegacyStaffPayments}
              onUpdateThresholds={(thresholds) =>
                handleChangeProfile('Soglie compensi staff', (p) => ({ ...p, staffThresholds: thresholds }))
              }
              payRequest={pageRequest.armed && pageRequest.intent === 'new-staff-payment' ? pageRequest.seq : null}
              newMemberRequest={pageRequest.armed && pageRequest.intent === 'new-staff-member' ? pageRequest.seq : null}
              thresholdsRequest={pageRequest.armed && pageRequest.intent === 'staff-thresholds' ? pageRequest.seq : null}
            />
          )}

          {view === 'grants' && (
            <GrantsSection
              grants={appState.grants}
              googleUserEmail={googleUserEmail}
              onAddGrant={handleAddGrant}
              onUpdateGrant={handleUpdateGrant}
              onDeleteGrant={handleDeleteGrant}
              onRestoreGrant={handleRestoreGrant}
              newGrantRequest={pageRequest.armed && pageRequest.intent === 'new-grant' ? pageRequest.seq : null}
            />
          )}

          {view === 'governance' && (
            <GovernanceSection
              roles={appState.roles}
              assemblies={appState.assemblies}
              profile={appState.profile}
              googleUserEmail={googleUserEmail}
              onGoogleSignIn={handleGoogleSignIn}
              onAddRole={handleAddRole}
              onUpdateRole={handleUpdateRole}
              onDeleteRole={handleDeleteRole}
              onRestoreRole={handleRestoreRole}
              onAddAssembly={handleAddAssembly}
              onUpdateAssembly={handleUpdateAssembly}
              assemblyRequest={pageRequest.armed && pageRequest.intent === 'new-assembly' ? pageRequest.seq : null}
              roleRequest={pageRequest.armed && pageRequest.intent === 'new-role' ? pageRequest.seq : null}
            />
          )}

          {view === 'notifications' && (
            <NotificationsView
              members={appState.members}
              events={appState.events}
              bookings={appState.bookings}
              gadgetOrders={appState.gadgetOrders}
              roles={appState.roles}
              assemblies={appState.assemblies}
              grants={appState.grants}
              transactions={appState.transactions}
              duplicateGroups={duplicateGroups}
              staff={appState.staff}
              receipts={appState.receipts}
              profile={appState.profile}
              initialFund={appState.initialFund}
              initialFundBank={appState.initialFundBank}
              initialFundCash={appState.initialFundCash}
              onUpdateProfile={handleUpdateProfile}
              ignoredDuplicateSignatures={ignoredDuplicateSignatures}
              onOpenDuplicatesModal={() => setIsDuplicatesModalOpen(true)}
              onNavigateTab={navigateLegacyTab}
              onOpenDeadlines={() => navigateToSection('scadenze')}
              resolvedRequest={
                pageRequest.armed && pageRequest.intent === 'open-resolved-alerts' ? pageRequest.seq : null
              }
              onSelectMember={(member) => {
                navigateToSection('soci');
                openReceiptForMember(member);
              }}
              onSelectBooking={(booking) => {
                navigateToSection('eventi');
                openReceiptForBooking(booking);
              }}
            />
          )}

          {view === 'receipts_config' && activeSection.part === 'registry' && (
            <ReceiptsSection
              profile={appState.profile}
              members={appState.members}
              receipts={appState.receipts || []}
              transactions={appState.transactions}
              onUpdateProfile={handleUpdateProfile}
              onCancelReceipt={handleCancelReceipt}
              onRestoreReceipt={handleRestoreReceipt}
              onReopenReceipt={(rec) => handleReopenReceiptFromRegistry(rec, false)}
              onResendReceipt={(rec) => handleReopenReceiptFromRegistry(rec, true)}
              onNewReceiptForMember={openReceiptForMember}
              onNewReceiptForTransaction={openReceiptForTransaction}
              onOpenTemplates={() => navigateToSection('ricevute-email')}
              newReceiptRequest={pageRequest.armed && pageRequest.intent === 'new-receipt' ? pageRequest.seq : null}
            />
          )}

          {view === 'receipts_config' && activeSection.part !== 'registry' && (
            <ReceiptSettingsSection
              profile={appState.profile}
              members={appState.members}
              onChangeProfile={handleChangeProfile}
              tabRequest={pageRequest.armed ? receiptTabForIntent(pageRequest.intent, pageRequest.seq) : null}
              onOpenSampleReceiptModal={() =>
                setReceiptModal({
                  isOpen: true,
                  member: appState.members[0],
                })
              }
            />
          )}

          {view === 'backup' && activeSection.part === 'association' && (
            <AssociationSection
              profile={appState.profile}
              onChangeProfile={handleChangeProfile}
              onOpenWizard={() => setIsOnboardingWizardOpen(true)}
              onOpenYearPicker={() => runIntent('open-year-picker')}
              onOpenDigitalCard={() => openDigitalCard()}
              onOpenReceipts={() => navigateToSection('ricevute-email')}
              onOpenGoogleForms={() => navigateToSection('importa-esporta')}
            />
          )}

          {view === 'backup' && activeSection.part === 'reset' && <ResetSection onReset={handleResetToDefaults} />}

          {view === 'backup' && activeSection.part === 'drive' && (
            <DriveSection
              state={appState}
              googleUserEmail={googleUserEmail}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onGoogleLogout={() => void handleGoogleLogout()}
              onReloadFromDrive={() => {
                if (googleUserEmail) void pullStateFromGoogleDrive(googleUserEmail);
              }}
              onChangeProfile={handleChangeProfile}
              onRestore={handleRestoreDrivePoint}
              localFileName={localFileName}
              lastLocalSavedAt={lastLocalSavedAt}
              onConnectLocalFile={() => void handleConnectLocalFile()}
              onSaveLocalFile={() => void handleSaveLocalFile()}
            />
          )}

          {view === 'backup' && activeSection.part === 'year' && (
            <YearArchiveSection
              state={appState}
              googleUserEmail={googleUserEmail}
              onArchiveFiscalYear={handleArchiveFiscalYear}
              onUpdateArchivedYear={handleUpdateArchivedYear}
              onAnonymize={handleAnonymizeArchivedHealthData}
              onChangeProfile={handleChangeProfile}
              onOpenYearPicker={() => runIntent('open-year-picker')}
              closeYearRequest={pageRequest.armed && pageRequest.intent === 'close-year' ? pageRequest.seq : null}
            />
          )}

          {view === 'backup' && activeSection.part === 'import-export' && (
            <ImportExportSection
              state={appState}
              googleUserEmail={googleUserEmail}
              onGoogleSignIn={() => void handleGoogleSignIn()}
              onChangeProfile={handleChangeProfile}
              onRestoreFromFile={handleRestoreFromFile}
              onImportFromSheet={handleImportFromSheet}
            />
          )}
          </Suspense>
      </AppShell>

      {/* Phase 5.2 & Blocco 1.5: Logout Confirmation Modal with Unsaved Changes Protection */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            {logoutUnsavedWarning ? (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 font-bold text-xs">
                    <AlertTriangle className="w-4 h-4 text-rose-700" />
                    <span>Ci sono modifiche non salvate su Google Drive</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    L&apos;ultimo salvataggio su Google Drive non è andato a buon fine (sessione
                    scaduta o connessione assente). Se cancelli ora i dati locali da questo
                    computer, le ultime modifiche andrebbero perse.
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={async () => {
                      await handleGoogleSignIn(false);
                      if (googleUserEmailRef.current) {
                        try {
                          await pushStateToGoogleDriveNow(
                            appStateRef.current,
                            googleUserEmailRef.current
                          );
                          setLogoutUnsavedWarning(false);
                        } catch {
                          // keep warning visible if save still fails
                        }
                      }
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors shadow-xs"
                  >
                    Riconnetti e salva
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const safeSlug =
                        (appStateRef.current.profile.name || 'ASD')
                          .trim()
                          .replace(/[^a-zA-Z0-9_-]+/g, '_')
                          .replace(/^_+|_+$/g, '') || 'ASD';
                      downloadLocalDatabaseFile(
                        `Backup_${safeSlug}_${appStateRef.current.profile.activeYear}_${todayIso()}.json`,
                        exportBackupJSON(appStateRef.current)
                      );
                    }}
                    className="w-full py-2 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-xs border border-blue-200 transition-colors"
                  >
                    Scarica backup sul PC
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmGoogleLogout(false)}
                    className="w-full py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs border border-slate-200 transition-colors"
                  >
                    Esci senza cancellare i dati
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLogoutUnsavedWarning(false);
                      setIsLogoutModalOpen(false);
                    }}
                    className="w-full py-1.5 px-4 rounded-xl text-slate-500 hover:text-slate-800 font-medium text-xs transition-colors"
                  >
                    Annulla
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h3 className="text-base font-extrabold text-slate-900">
                    Disconnessione Account Google
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Vuoi cancellare i dati dell&apos;associazione da questo computer?{' '}
                    <strong className="text-slate-800">(consigliato sui PC condivisi)</strong>
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    I dati salvati su Google Drive o nel tuo file <code className="font-mono">.json</code> non
                    verranno toccati e saranno ricaricati automaticamente al prossimo accesso.
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => confirmGoogleLogout(true)}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors shadow-xs"
                  >
                    Sì, esci e cancella i dati da questo computer (Consigliato)
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmGoogleLogout(false)}
                    className="w-full py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs border border-slate-200 transition-colors"
                  >
                    No, esci mantenendo la copia locale su questo PC
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLogoutModalOpen(false)}
                    className="w-full py-1.5 px-4 rounded-xl text-slate-500 hover:text-slate-800 font-medium text-xs transition-colors"
                  >
                    Annulla
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Blocco 1.7: Local .JSON File Open Confirmation Modal */}
      {pendingLocalFileOpenModal?.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-slate-900">
                Conferma Apertura File Locale (.json)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Stai per caricare il file{' '}
                <strong className="font-mono text-slate-900">
                  {pendingLocalFileOpenModal.fileName}
                </strong>
                . I dati attualmente aperti verranno sostituiti (previo salvataggio automatico di
                un backup di sicurezza).
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Nome Associazione:</span>
                <strong className="text-slate-900">
                  {pendingLocalFileOpenModal.parsedState.profile?.name || 'N/D'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Anno Sportivo Attivo:</span>
                <strong className="font-mono text-slate-900">
                  {pendingLocalFileOpenModal.parsedState.profile?.activeYear || 'N/D'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Numero Soci in Anagrafica:</span>
                <strong className="font-mono text-emerald-700">
                  {pendingLocalFileOpenModal.parsedState.members?.length || 0}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Numero Movimenti di Cassa:</span>
                <strong className="font-mono text-blue-700">
                  {pendingLocalFileOpenModal.parsedState.transactions?.length || 0}
                </strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingLocalFileOpenModal(null)}
                className="py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
              >
                Annulla
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => void confirmPendingLocalFileOpen()}
                className="py-2 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors shadow-xs"
              >
                Conferma e Apri File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Blocco 1.7: Pre-Action Backup Failure Confirmation Prompt */}
      {backupFailurePrompt?.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-rose-900">
                Backup non riuscito: vuoi procedere comunque?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Non è stato possibile completare il backup automatico su Google Drive prima
                dell&apos;operazione <strong>{backupFailurePrompt.actionLabel}</strong>. Puoi
                scaricare una copia di sicurezza sul PC oppure scegliere se procedere comunque.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const safeSlug =
                    (appStateRef.current.profile.name || 'ASD')
                      .trim()
                      .replace(/[^a-zA-Z0-9_-]+/g, '_')
                      .replace(/^_+|_+$/g, '') || 'ASD';
                  downloadLocalDatabaseFile(
                    `Backup_Emergenza_${safeSlug}_${appStateRef.current.profile.activeYear}_${todayIso()}.json`,
                    exportBackupJSON(appStateRef.current)
                  );
                }}
                className="w-full py-2 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold text-xs border border-blue-200 transition-colors"
              >
                Scarica prima backup .JSON sul PC
              </button>
              <button
                type="button"
                onClick={() => {
                  const proceed = backupFailurePrompt.onProceedAnyway;
                  setBackupFailurePrompt(null);
                  proceed();
                }}
                className="w-full py-2 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs transition-colors"
              >
                Procedi comunque
              </button>
              <button
                type="button"
                onClick={() => setBackupFailurePrompt(null)}
                className="w-full py-1.5 px-4 rounded-xl text-slate-500 hover:text-slate-800 font-medium text-xs transition-colors"
              >
                Annulla operazione
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Finestra dei possibili doppi, per tutta l'app (redesign 2b-2d: pannello laterale). */}
      <DuplicatesPanel
        open={isDuplicatesModalOpen}
        onClose={() => {
          // When closing the modal, mark any remaining displayed groups as reviewed/ignored so they don't keep nagging
          if (duplicateGroups.length > 0) {
            const current = new Set(appState.profile.ignoredDuplicateSignatures || []);
            duplicateGroups.forEach((g) => current.add(g.signature));
            handleUpdateProfile({
              ...appState.profile,
              ignoredDuplicateSignatures: Array.from(current),
            });
          }
          setTargetDuplicateTxIds([]);
          setIsDuplicatesModalOpen(false);
        }}
        groups={duplicateGroups}
        onDeleteTransactions={handleDeleteDuplicates}
        onRestoreTransactions={handleRestoreDuplicates}
        onIgnoreGroupSignature={(sig) => {
          const current = appState.profile.ignoredDuplicateSignatures || [];
          if (!current.includes(sig)) {
            handleUpdateProfile({
              ...appState.profile,
              ignoredDuplicateSignatures: [...current, sig],
            });
          }
        }}
        onIgnoreAllGroups={(sigs) => {
          const current = new Set(appState.profile.ignoredDuplicateSignatures || []);
          sigs.forEach((s) => current.add(s));
          handleUpdateProfile({
            ...appState.profile,
            ignoredDuplicateSignatures: Array.from(current),
          });
          setTargetDuplicateTxIds([]);
        }}
        ignoredCount={ignoredDuplicateSignatures.length}
        onResetIgnoredGroups={() => {
          handleUpdateProfile({
            ...appState.profile,
            ignoredDuplicateSignatures: [],
          });
          // FIX 9: no re-scan of the whole ledger; the check stays limited to this session's new movements.
        }}
        mode={duplicateDetectionMode}
        onChangeMode={(mode) =>
          handleUpdateProfile({
            ...appState.profile,
            duplicateDetectionMode: mode,
          })
        }
      />

      {/* Global Receipt & Estimate Modal (Lazy-loaded on open) */}
      {receiptModal.isOpen && (
        <Suspense fallback={null}>
          <ReceiptIssuePanel
            onClose={() => setReceiptModal({ isOpen: false })}
            member={
              (receiptModal.member && appState.members.find((m) => m.id === receiptModal.member?.id)) ||
              receiptModal.member
            }
            booking={receiptModal.booking}
            transaction={receiptModal.transaction}
            gadgetOrder={receiptModal.gadgetOrder}
            existingReceipt={receiptModal.existingReceipt}
            initialOpenGmailPanel={receiptModal.initialOpenGmailPanel}
            receipts={appState.receipts || []}
            events={appState.events}
            gadgets={appState.gadgets}
            googleUserEmail={googleUserEmail}
            profile={appState.profile}
            onChangeProfile={handleChangeProfile}
            onChangeMember={handleChangeMember}
            onIssueReceipt={handleIssueReceipt}
            onUpdateReceiptDriveLink={handleUpdateReceiptDriveLink}
            onMarkEmailSent={handleMarkReceiptEmailSent}
            onOpenRegistry={() => {
              setReceiptModal({ isOpen: false });
              navigateToSection('ricevute');
            }}
            onOpenSettings={() => {
              setReceiptModal({ isOpen: false });
              navigateToSection('ricevute-email');
            }}
            onOpenStampSettings={() => {
              setReceiptModal({ isOpen: false });
              navigateToSection('ricevute-email');
              runIntent('open-receipt-stamp');
            }}
          />
        </Suspense>
      )}

      {/* Global Digital Membership Card Generator & Template Designer Modal (Lazy-loaded on open) */}
      {digitalCardModal.isOpen && (
        <Suspense fallback={null}>
          <DigitalCardPanel
            onClose={() => setDigitalCardModal({ isOpen: false, mode: 'design' })}
            mode={digitalCardModal.mode}
            memberId={digitalCardModal.memberId}
            members={appState.members}
            profile={appState.profile}
            onChangeProfile={handleChangeProfile}
            onChangeMember={handleChangeMember}
          />
        </Suspense>
      )}

      {/* Global Google Drive Sync Conflict & Multi-Candidate Resolution Modal (Phase 1) */}
      <SyncConflictModal
        isOpen={syncConflictModal.isOpen}
        localState={appState}
        remoteState={syncConflictModal.remoteState}
        candidates={syncConflictModal.candidates}
        selectedCandidateId={syncConflictModal.selectedCandidateId}
        isResolving={syncConflictModal.isResolving}
        onUseRemote={handleResolveConflictUseRemote}
        onPushLocal={handleResolveConflictPushLocal}
        onSelectCandidate={handleSelectDriveCandidate}
      />

      {/* FIX 2: read-only overlay while the Drive database is loading or failed to load.
          Sits above everything (z-60), including the sidebar (z-50): while it is shown no modal can be opened. */}
      {/* FIX 6: scheda in sola lettura perché il gestionale è aperto in un'altra scheda */}
      {tabRole === 'reader' && (
        <div
          id="other-tab-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="other-tab-overlay-title"
          className="no-print fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-800">
            <h2 id="other-tab-overlay-title" className="font-bold text-slate-900 text-base">
              Il gestionale è aperto in un&apos;altra scheda
            </h2>
            <p>Si lavora in una scheda alla volta, così i dati non si sovrascrivono.</p>
            <button
              type="button"
              onClick={() => void handleUseThisTab()}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg"
            >
              Usa questa scheda
            </button>
          </div>
        </div>
      )}

      {tabRole !== 'reader' && googleUserEmail && !isDriveReady && (
        <div
          id="drive-loading-overlay"
          className="no-print fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-800">
            {drivePullFailed ? (
              <>
                <div className="font-bold text-rose-800 text-base">
                  Database su Google Drive NON caricato
                </div>
                <p>
                  Per proteggere i dati l&apos;app è in <strong>sola lettura</strong>: nessuna
                  modifica viene accettata finché il database non viene caricato.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => googleUserEmail && void pullStateFromGoogleDrive(googleUserEmail)}
                    className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg"
                  >
                    Riprova a caricare
                  </button>
                  {driveAuthExpiredNotice && (
                    <button
                      type="button"
                      onClick={() => handleGoogleSignIn(false)}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg"
                    >
                      Riconnetti Google
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void confirmGoogleLogout(false)}
                    className="px-4 py-2 border border-slate-300 hover:bg-slate-100 font-semibold rounded-lg"
                  >
                    Disconnetti
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="font-bold text-slate-900 text-base">
                  Caricamento del database da Google Drive…
                </div>
                <p className="text-slate-600">
                  Attendi qualche secondo: le modifiche sono bloccate finché i dati non sono
                  caricati.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Phase 7: Guided First-Start & Multi-Association Onboarding Wizard Modal */}
      <OnboardingWizardModal
        isOpen={isOnboardingWizardOpen}
        profile={appState.profile}
        onClose={() => setIsOnboardingWizardOpen(false)}
        onSaveProfile={(updatedProfile) => {
          handleUpdateProfile(updatedProfile);
        }}
      />

      {/* Phase 7: Privacy (/privacy) and Terms (/termini) Modal View */}
      {modalLegalPage && (
        <LegalPagesView
          page={modalLegalPage}
          isStandalonePage={false}
          onSwitchPage={(nextPage) => setModalLegalPage(nextPage)}
          onClose={() => setModalLegalPage(null)}
        />
      )}
    </div>
  );
}


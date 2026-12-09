export type SaveQueueStatus = 'idle' | 'pending' | 'saving' | 'error';

export interface SaveQueueOptions {
  onStatusChange?: (status: SaveQueueStatus, error?: unknown) => void;
  lockName?: string;
}

export interface SaveQueue<T> {
  enqueue(state: T): void;
  flush(): Promise<void>;
  cancelPending(): void;
  getStatus(): SaveQueueStatus;
}

/**
 * Serialized, debounced save queue with Web Locks API cross-tab coordination.
 * Guarantees at most one `saveFn` is in flight at any time, coalesces rapid updates,
 * and ensures an update arriving during an in-flight save is persisted right after.
 */
export function createSaveQueue<T>(
  saveFn: (state: T) => Promise<void>,
  debounceMs = 2000,
  options?: SaveQueueOptions
): SaveQueue<T> {
  let status: SaveQueueStatus = 'idle';
  let pendingState: T | null = null;
  let hasPendingState = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let activeLoopPromise: Promise<void> | null = null;
  const lockName = options?.lockName || 'gestionale_asd_drive_save';

  const setStatus = (next: SaveQueueStatus, err?: unknown) => {
    status = next;
    options?.onStatusChange?.(next, err);
  };

  const clearTimer = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const executeWithOptionalWebLock = async (fn: () => Promise<void>): Promise<void> => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.locks &&
      typeof navigator.locks.request === 'function'
    ) {
      await navigator.locks.request(lockName, { mode: 'exclusive' }, async () => {
        await fn();
      });
    } else {
      await fn();
    }
  };

  const drainQueue = (): Promise<void> => {
    if (activeLoopPromise) {
      return activeLoopPromise;
    }
    // Niente da salvare (es. il timer di debounce scatta dopo che il ciclo precedente ha già
    // salvato lo stato): non avviare un ciclo vuoto.
    if (!hasPendingState) {
      return Promise.resolve();
    }

    const runLoop = async (): Promise<void> => {
      while (hasPendingState) {
        const snapshotToSave = pendingState as T;
        pendingState = null;
        hasPendingState = false;
        setStatus('saving');

        try {
          await executeWithOptionalWebLock(async () => {
            await saveFn(snapshotToSave);
          });
        } catch (err) {
          // If no newer state arrived while this save failed, transition to error and stop loop
          if (!hasPendingState) {
            setStatus('error', err);
            return;
          }
        }
      }
      setStatus('idle');
    };

    // Il riferimento al ciclo attivo viene azzerato SOLO dopo che è stato assegnato
    // (.finally è sempre asincrono): un ciclo concluso non può restare "attivo" per sempre
    // e bloccare tutti i salvataggi successivi (difetto trovato a dicembre 2026).
    const loop: Promise<void> = runLoop().finally(() => {
      if (activeLoopPromise === loop) {
        activeLoopPromise = null;
      }
    });
    activeLoopPromise = loop;
    return loop;
  };

  const scheduleDrain = () => {
    clearTimer();
    if (debounceMs <= 0) {
      void drainQueue();
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void drainQueue();
    }, debounceMs);
  };

  return {
    enqueue(state: T): void {
      pendingState = state;
      hasPendingState = true;
      if (status !== 'saving') {
        setStatus('pending');
      }
      scheduleDrain();
    },

    async flush(): Promise<void> {
      clearTimer();
      if (hasPendingState) {
        await drainQueue();
      } else if (activeLoopPromise) {
        await activeLoopPromise;
      }
    },

    cancelPending(): void {
      clearTimer();
      pendingState = null;
      hasPendingState = false;
      if (status === 'pending') {
        setStatus('idle');
      }
    },

    getStatus(): SaveQueueStatus {
      return status;
    },
  };
}

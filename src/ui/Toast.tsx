import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Info, type LucideIcon } from 'lucide-react';
import { Button } from './Button';
import { Icon } from './Icon';
import { t } from '../i18n';

/** Durata predefinita di un messaggio (spec §7.4: circa 5 secondi per poter annullare). */
export const TOAST_DEFAULT_MS = 5000;

export interface ToastOptions {
  message: string;
  tone?: 'success' | 'info' | 'danger';
  /** Se presente, il messaggio mostra "Annulla", che chiama questa funzione. */
  undo?: () => void;
  /** Un secondo pulsante (es. "Emetti ricevuta"): chiude il messaggio e poi agisce, come "Annulla". */
  action?: { label: string; onSelect: () => void };
  durationMs?: number;
}

interface ToastApi {
  show(options: ToastOptions): void;
  dismiss(): void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONE_ICON: Record<NonNullable<ToastOptions['tone']>, LucideIcon> = {
  success: Check,
  info: Info,
  danger: AlertTriangle,
};

/**
 * Pacchetto D-7: con un pannello laterale aperto (<dialog> modale con data-toast-host) il resto della pagina è
 * inerte, quindi il messaggio va messo dentro il pannello, o il suo «Annulla» non si potrebbe premere.
 * Il messaggio appartiene al pannello aperto quando è comparso: un messaggio di prima resta nella pagina,
 * e se il suo pannello si chiude torna nella pagina. Le piccole conferme non ospitano messaggi.
 */
function currentToastHost(): Element | null {
  if (typeof document === 'undefined') return null;
  const panels = document.querySelectorAll('dialog[open][data-toast-host]');
  return panels.length > 0 ? panels[panels.length - 1] : null;
}

function useToastHost(owner: Element | null): Element | null {
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    if (!owner) {
      setHost(null);
      return;
    }
    const pick = () => {
      const still = owner.isConnected && owner.hasAttribute('open') ? owner : null;
      setHost((prev) => (prev === still ? prev : still));
    };
    pick();
    const observer = new MutationObserver(pick);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    return () => observer.disconnect();
  }, [owner]);
  return host;
}

/** Un solo messaggio alla volta: uno nuovo sostituisce il precedente, e il suo timer. */
export function ToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [current, setCurrent] = useState<(ToastOptions & { key: number; owner: Element | null }) | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const seqRef = useRef(0);

  const dismiss = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setCurrent(null);
  }, []);

  const show = useCallback((options: ToastOptions) => {
    window.clearTimeout(timerRef.current);
    const key = ++seqRef.current;
    setCurrent({ ...options, key, owner: currentToastHost() });
    timerRef.current = window.setTimeout(
      () => setCurrent((shown) => (shown?.key === key ? null : shown)),
      options.durationMs ?? TOAST_DEFAULT_MS,
    );
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  // "Annulla" e l'azione agiscono solo sul messaggio visibile in questo momento.
  const undoCurrent = () => {
    const undo = current?.undo;
    dismiss();
    undo?.();
  };
  const actCurrent = () => {
    const action = current?.action;
    dismiss();
    action?.onSelect();
  };

  const host = useToastHost(current?.owner ?? null);
  const region = (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center px-4 pb-4 sm:bottom-0 sm:pb-6"
    >
      {current && <ToastCard key={current.key} toast={current} onUndo={undoCurrent} onAction={actCurrent} />}
    </div>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {host && host.isConnected ? createPortal(region, host) : region}
    </ToastContext.Provider>
  );
}

/** Il riquadro di un messaggio, con "Annulla" e l'eventuale azione. */
export function ToastCard({
  toast,
  onUndo,
  onAction,
}: {
  toast: ToastOptions;
  onUndo: () => void;
  onAction: () => void;
}): JSX.Element {
  const tone = toast.tone ?? 'success';
  return (
    <div className="pointer-events-auto flex max-w-md flex-wrap items-center gap-3 rounded-card border border-border-strong bg-surface py-2 pl-4 pr-2 text-foreground shadow-sm">
      <Icon icon={TONE_ICON[tone]} tone={tone} />
      <p className="flex-1 text-base">{toast.message}</p>
      {(toast.undo || toast.action) && (
        <div className="flex items-center gap-1">
          {toast.undo && (
            <Button variant="ghost" onClick={onUndo}>
              {t('common.actions.undo')}
            </Button>
          )}
          {toast.action && (
            <Button variant="ghost" onClick={onAction}>
              {toast.action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast deve stare dentro ToastProvider');
  return api;
}

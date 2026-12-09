import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from 'react';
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

/** Un solo messaggio alla volta: uno nuovo sostituisce il precedente, e il suo timer. */
export function ToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [current, setCurrent] = useState<(ToastOptions & { key: number }) | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const seqRef = useRef(0);

  const dismiss = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setCurrent(null);
  }, []);

  const show = useCallback((options: ToastOptions) => {
    window.clearTimeout(timerRef.current);
    const key = ++seqRef.current;
    setCurrent({ ...options, key });
    timerRef.current = window.setTimeout(
      () => setCurrent((shown) => (shown?.key === key ? null : shown)),
      options.durationMs ?? TOAST_DEFAULT_MS,
    );
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  // "Annulla" agisce solo sul messaggio visibile in questo momento.
  const undoCurrent = () => {
    const undo = current?.undo;
    dismiss();
    undo?.();
  };

  const tone = current?.tone ?? 'success';

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center px-4 pb-4 sm:bottom-0 sm:pb-6"
      >
        {current && (
          <div
            key={current.key}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-card border border-border-strong bg-surface py-2 pl-4 pr-2 text-foreground shadow-sm"
          >
            <Icon icon={TONE_ICON[tone]} tone={tone} />
            <p className="flex-1 text-base">{current.message}</p>
            {current.undo && (
              <Button variant="ghost" onClick={undoCurrent}>
                {t('common.actions.undo')}
              </Button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast deve stare dentro ToastProvider');
  return api;
}

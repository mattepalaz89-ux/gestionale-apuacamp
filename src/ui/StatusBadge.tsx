import type { JSX } from 'react';
import { AlertTriangle, Check, Info, XCircle, type LucideIcon } from 'lucide-react';
import { Icon } from './Icon';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatusBadgeProps {
  tone: StatusTone;
  /** Sostituisce l'icona predefinita del tono. */
  icon?: LucideIcon;
  /** Il testo è sempre visibile: il colore da solo non basta a capire lo stato. */
  children: string;
}

const DEFAULT_ICON: Record<StatusTone, LucideIcon | null> = {
  success: Check,
  warning: AlertTriangle,
  danger: XCircle,
  info: Info,
  neutral: null,
};

// Classi scritte per intero: Tailwind non genera classi composte a pezzi.
const TONE_CLASS: Record<StatusTone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-surface-muted text-muted-foreground',
};

export function StatusBadge({ tone, icon, children }: StatusBadgeProps): JSX.Element {
  const shown = icon ?? DEFAULT_ICON[tone];
  return (
    <span className={`inline-flex items-center gap-1 rounded-control px-2 py-1 text-sm font-medium ${TONE_CLASS[tone]}`}>
      {shown && <Icon icon={shown} />}
      {children}
    </span>
  );
}

import type { JSX } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Tratto unico per tutte le icone dell'interfaccia. */
export const ICON_STROKE = 1.75;
/** Le sole due dimensioni ammesse, in pixel. */
export const ICON_PX = { sm: 16, md: 20 } as const;

export type IconSize = keyof typeof ICON_PX;
export type IconTone = 'inherit' | 'success' | 'warning' | 'danger' | 'info';

export interface IconProps {
  icon: LucideIcon;
  size?: IconSize;
  /** Colore proprio solo per un significato (successo, avviso...), sempre accanto a un testo. */
  tone?: IconTone;
  /** Etichetta per i lettori di schermo. Senza etichetta l'icona è decorativa e nascosta. */
  label?: string;
  className?: string;
}

// Classi scritte per intero: Tailwind non genera classi composte a pezzi (`text-${tone}`).
const TONE_CLASS: Record<IconTone, string> = {
  inherit: '',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  info: 'text-info',
};

export function Icon({ icon: LucideComponent, size = 'sm', tone = 'inherit', label, className }: IconProps): JSX.Element {
  const px = ICON_PX[size];
  const classes = ['shrink-0', TONE_CLASS[tone], className].filter(Boolean).join(' ');
  const a11y = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true as const, focusable: 'false' as const };
  return <LucideComponent width={px} height={px} strokeWidth={ICON_STROKE} className={classes} {...a11y} />;
}

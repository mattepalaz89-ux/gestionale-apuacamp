import type { JSX, ReactNode } from 'react';

export interface CardProps {
  title?: string;
  /** Pulsanti o menu nell'intestazione, a destra del titolo. */
  actions?: ReactNode;
  as?: 'section' | 'div';
  children: ReactNode;
}

export function Card({ title, actions, as: Tag = 'section', children }: CardProps): JSX.Element {
  return (
    <Tag className="rounded-card border border-border bg-surface p-4">
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold text-foreground">{title}</h2>}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}

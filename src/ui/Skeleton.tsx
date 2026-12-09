import type { JSX } from 'react';
import { t } from '../i18n';

export interface SkeletonProps {
  /** Numero di righe segnaposto (predefinito 3). */
  lines?: number;
}

/** Segnaposto mentre i dati si caricano; annunciato una volta come "Caricamento…". */
export function Skeleton({ lines = 3 }: SkeletonProps): JSX.Element {
  return (
    <div role="status" aria-label={t('common.states.loading')} className="flex flex-col gap-2">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-4 animate-pulse rounded-control bg-surface-muted" />
      ))}
    </div>
  );
}

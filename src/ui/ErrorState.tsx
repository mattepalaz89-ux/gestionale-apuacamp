import type { JSX } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Icon } from './Icon';
import { Button } from './Button';
import { t } from '../i18n';

export interface ErrorStateProps {
  title: string;
  /** Cosa è successo e cosa fare, in parole semplici. */
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({ title, description, onRetry, retryLabel }: ErrorStateProps): JSX.Element {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-card border border-border bg-danger-soft p-4">
      <p className="flex items-center gap-2 text-base font-semibold text-danger">
        <Icon icon={AlertTriangle} tone="danger" />
        {title}
      </p>
      <p className="text-sm text-foreground">{description}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {retryLabel ?? t('common.actions.retry')}
        </Button>
      )}
    </div>
  );
}

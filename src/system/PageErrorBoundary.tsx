// Al posto della pagina tutta bianca (pacchetto E-1): se una pagina non si apre, un messaggio con
// «Ricarica la pagina». Il caso più comune è una versione nuova del gestionale uscita con la scheda aperta.
import { Component, type ErrorInfo, type JSX, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import { isChunkLoadError } from './lazyPage';

export type PageErrorKind = 'newVersion' | 'error';

export function PageErrorMessage({
  kind,
  onReload,
  fullPage = false,
}: {
  kind: PageErrorKind;
  onReload(): void;
  fullPage?: boolean;
}): JSX.Element {
  const box = (
    <div
      role="alert"
      data-testid="page-error"
      className="mx-auto flex max-w-xl flex-col items-start gap-4 rounded-card border border-border bg-surface p-6"
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Icon icon={AlertTriangle} tone="warning" />
        {kind === 'newVersion' ? t('system.pageError.newVersionTitle') : t('system.pageError.title')}
      </h2>
      <p className="text-base">
        {kind === 'newVersion' ? t('system.pageError.newVersionText') : t('system.pageError.text')}
      </p>
      <Button icon={RefreshCw} onClick={onReload}>
        {t('system.pageError.reload')}
      </Button>
    </div>
  );
  return fullPage ? <div className="min-h-screen bg-canvas p-4 pt-16 text-foreground">{box}</div> : box;
}

export interface PageErrorBoundaryProps {
  /** Cambia quando si apre un'altra pagina: il messaggio sparisce e si riprova. */
  resetKey?: string;
  onReload(): void;
  /** Tutto lo schermo (fuori dall'app). */
  fullPage?: boolean;
  children: ReactNode;
}

interface State {
  kind: PageErrorKind | null;
}

export class PageErrorBoundary extends Component<PageErrorBoundaryProps, State> {
  state: State = { kind: null };

  static getDerivedStateFromError(error: unknown): State {
    return { kind: isChunkLoadError(error) ? 'newVersion' : 'error' };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Pagina non aperta:', error, info.componentStack);
  }

  componentDidUpdate(prev: PageErrorBoundaryProps): void {
    if (this.state.kind && prev.resetKey !== this.props.resetKey) this.setState({ kind: null });
  }

  render(): ReactNode {
    if (!this.state.kind) return this.props.children;
    return <PageErrorMessage kind={this.state.kind} onReload={this.props.onReload} fullPage={this.props.fullPage} />;
  }
}

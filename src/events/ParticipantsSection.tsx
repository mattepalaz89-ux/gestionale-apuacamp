// Blocco "Iscritti" della pagina Eventi (redesign 2b-1b): intestazione, tabella o lista, stato vuoto.
import type { JSX } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { formatCurrency, t } from '../i18n';
import { ParticipantList } from './ParticipantList';
import { ParticipantsTable } from './ParticipantsTable';
import type { ParticipantHandlers, ParticipantView } from './participantBadges';

export interface ParticipantsSectionProps {
  rows: ParticipantView[];
  /** Da 1024 px la tabella, sotto la lista (stesso punto di passaggio della navigazione). */
  isDesktop: boolean;
  collected: number;
  pending: number;
  handlers: ParticipantHandlers;
  onAddBooking(): void;
}

export function ParticipantsSection(props: ParticipantsSectionProps): JSX.Element {
  const { rows, isDesktop, handlers } = props;
  return (
    <section data-testid="events-participants" className="overflow-hidden rounded-card border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="text-base font-semibold text-foreground">
          {t('events.participants.title', { count: String(rows.length) })}
        </h3>
        <p className="text-sm text-muted-foreground tabular-nums">
          {t('events.participants.totals', {
            collected: formatCurrency(props.collected),
            pending: formatCurrency(props.pending),
          })}
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('events.participants.empty.title')}
          description={t('events.participants.empty.description')}
          action={
            <Button icon={UserPlus} onClick={props.onAddBooking}>
              {t('events.participants.empty.action')}
            </Button>
          }
        />
      ) : isDesktop ? (
        <ParticipantsTable rows={rows} handlers={handlers} />
      ) : (
        <ParticipantList rows={rows} handlers={handlers} />
      )}
    </section>
  );
}

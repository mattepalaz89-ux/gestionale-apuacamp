// Iscritti su telefono e tablet (redesign 2b-1b): ogni iscritto è un pulsante che apre la scheda.
import type { JSX } from 'react';
import { ChevronRight } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { CardToFixBadge, NeedsBadges, NewMemberBadge, PaymentBadge } from './participantBadges';
import type { ParticipantRowsProps } from './ParticipantsTable';

export function ParticipantList({ rows, handlers }: ParticipantRowsProps): JSX.Element {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => {
        const b = row.booking;
        return (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => handlers.onOpen(b.id)}
              className="flex min-h-11 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{b.childName}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <PaymentBadge state={row.payment} />
                  {!row.member && <NewMemberBadge />}
                  <NeedsBadges needs={row.needs} />
                  {row.cardNeedsAction && <CardToFixBadge />}
                </span>
              </span>
              <Icon icon={ChevronRight} className="shrink-0 text-muted-foreground" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

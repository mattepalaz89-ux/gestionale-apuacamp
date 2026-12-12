// Soci su telefono e tablet (redesign 2b-5a, scelta 9): nome che apre la scheda, gruppo · tessera · scadenza,
// stati e note con icona e testo, menu delle azioni.
import type { JSX } from 'react';
import { Check, CheckCircle2, FileSignature, XCircle } from 'lucide-react';
import { MoreMenu } from '../ui/MoreMenu';
import { StatusBadge } from '../ui/StatusBadge';
import { formatEventDate } from '../events/format';
import { t } from '../i18n';
import { MemberNotes, cardLabel, memberMenuItems } from './memberRow';
import type { MembersRowsProps } from './MembersTable';

export function MembersList({ rows, profile, handlers }: MembersRowsProps): JSX.Element {
  return (
    <ul className="divide-y divide-border">
      {rows.map((m) => {
        const details = [
          m.group,
          cardLabel(m, profile),
          m.expiryDate ? t('members.row.expiry', { date: formatEventDate(m.expiryDate) }) : t('members.row.noExpiry'),
        ];
        return (
          <li key={m.id} className="flex items-start gap-2 py-3 pl-4 pr-2">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <button
                id={`btn-member-quick-info-name-${m.id}`}
                type="button"
                onClick={() => handlers.onOpen(m)}
                className="block w-full break-words rounded-control text-left font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {m.childName}
              </button>
              <span className="text-sm text-muted-foreground">{details.join(' · ')}</span>
              <span className="flex flex-wrap gap-1">
                <StatusBadge tone={m.isPaid ? 'success' : 'danger'} icon={m.isPaid ? CheckCircle2 : XCircle}>
                  {t(m.isPaid ? 'members.row.paid' : 'members.row.unpaid')}
                </StatusBadge>
                <StatusBadge
                  tone={m.formSignedAndArchived ? 'success' : 'warning'}
                  icon={m.formSignedAndArchived ? Check : FileSignature}
                >
                  {t(m.formSignedAndArchived ? 'members.row.formSigned' : 'members.row.formUnsigned')}
                </StatusBadge>
              </span>
              <MemberNotes m={m} />
            </div>
            <MoreMenu
              iconOnly
              label={t('members.row.moreFor', { name: m.childName })}
              items={memberMenuItems(m, handlers, { withToggles: true })}
            />
          </li>
        );
      })}
    </ul>
  );
}

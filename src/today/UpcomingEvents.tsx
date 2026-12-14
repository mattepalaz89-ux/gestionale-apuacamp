// Prossimi eventi della pagina Oggi (redesign 2b-4, NOT-04): i segnali del briefing, il dettaglio resta in Eventi.
import type { JSX } from 'react';
import { ArrowRight, CalendarDays, Camera, IdCard, Mail, ShieldAlert, Sparkles, type LucideIcon } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { Icon } from '../ui/Icon';
import { t, tPlural, type PluralKey } from '../i18n';
import type { PreEventBriefing } from '../types';
import { formatIsoToDisplay } from '../utils/dates';

export interface UpcomingEventsProps {
  /** Già filtrati e ordinati con `upcomingEvents`. */
  briefings: PreEventBriefing[];
  onOpenEvents(): void;
}

const SIGNALS: { key: PluralKey; icon: LucideIcon; count(b: PreEventBriefing): number }[] = [
  { key: 'today.events.missingCards', icon: IdCard, count: (b) => b.missingOrExpiredCardList.length },
  { key: 'today.events.allergies', icon: ShieldAlert, count: (b) => b.allergiesList.length },
  { key: 'today.events.specialNeeds', icon: Sparkles, count: (b) => b.specialNeedsList.length },
  { key: 'today.events.noPhoto', icon: Camera, count: (b) => b.noPhotoConsentList.length },
  { key: 'today.events.emails', icon: Mail, count: (b) => b.pendingEmailsList.length },
];

export function UpcomingEvents({ briefings, onOpenEvents }: UpcomingEventsProps): JSX.Element {
  return (
    <Card title={t('today.events.title')}>
      <div className="flex flex-col gap-4">
        {briefings.length === 0 ? (
          <EmptyState icon={CalendarDays} title={t('today.events.empty')} />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {briefings.map((b) => {
              const when =
                b.daysUntilEvent === 0 ? t('today.events.today') : tPlural('today.events.inDays', b.daysUntilEvent);
              const signals = SIGNALS.map((s) => ({ ...s, n: s.count(b) })).filter((s) => s.n > 0);
              return (
                <li key={b.event.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <p className="break-words text-sm font-medium text-foreground">{b.event.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {`${formatIsoToDisplay(b.event.date)} · ${when} · ${tPlural('today.events.participants', b.totalConfirmed)}`}
                  </p>
                  {signals.length > 0 && (
                    <ul className="flex flex-col gap-1 text-sm text-warning">
                      {signals.map((s) => (
                        <li key={s.key} className="flex items-center gap-2">
                          <Icon icon={s.icon} />
                          {tPlural(s.key, s.n)}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div>
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenEvents}>
            {t('today.events.open')}
          </Button>
        </div>
      </div>
    </Card>
  );
}

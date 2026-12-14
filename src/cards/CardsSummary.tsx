// Numeri in alto di Tessere e rinnovi (redesign 2b-6a, scelta 4, TES-02): stesse regole di prima.
import type { JSX } from 'react';
import { t } from '../i18n';
import type { CardsStats } from './cardsRegistry';

export function CardsSummary({ stats }: { stats: CardsStats }): JSX.Element {
  const items = [
    {
      id: 'active',
      label: t('cards.summary.active'),
      value: t('cards.summary.activeOf', { count: stats.active, total: stats.total }),
    },
    { id: 'tessera365', label: t('cards.summary.tessera365'), value: String(stats.tessera365) },
    { id: 'enrolled', label: t('cards.summary.enrolledToRenew'), value: String(stats.enrolledToRenew) },
    { id: 'inactive', label: t('cards.summary.inactive'), value: String(stats.inactive) },
  ];
  return (
    <dl
      aria-label={t('cards.summary.label')}
      data-testid="cards-summary"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      {items.map((i) => (
        <div key={i.id} className="flex flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3">
          <dt className="text-sm text-muted-foreground">{i.label}</dt>
          <dd className="text-lg font-semibold text-foreground tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

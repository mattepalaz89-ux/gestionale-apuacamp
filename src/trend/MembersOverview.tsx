// "Soci e tessere" della pagina Andamento (redesign 2b-3, CRU-07, TES-02).
import type { JSX } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { t, tPlural } from '../i18n';
import type { cardsOverview } from './overview';

export interface MembersOverviewProps {
  overview: ReturnType<typeof cardsOverview>;
  onOpenCards(): void;
  onOpenMembers(): void;
}

export function MembersOverview({ overview, onOpenCards, onOpenMembers }: MembersOverviewProps): JSX.Element {
  return (
    <Card title={t('trend.members.title')}>
      <div className="flex flex-col gap-4">
        <p className="text-2xl font-semibold tabular-nums text-foreground">
          {tPlural('trend.members.count', overview.total)}
        </p>
        <dl aria-label={t('trend.members.byType')} className="grid grid-cols-2 gap-2">
          {overview.byType.map((b) => (
            <div key={b.type} className="flex flex-col gap-1 rounded-control bg-surface-muted p-2">
              <dt className="break-words text-sm text-muted-foreground">{b.label}</dt>
              <dd className="text-base font-semibold tabular-nums text-foreground">{b.count}</dd>
            </div>
          ))}
        </dl>
        <ul className="flex flex-col gap-1 text-sm">
          {overview.expiring > 0 ? (
            <li className="text-warning">{tPlural('trend.members.expiring', overview.expiring)}</li>
          ) : (
            <li className="text-muted-foreground">{t('trend.members.noneExpiring')}</li>
          )}
          {overview.expired > 0 && (
            <li className="text-danger">{tPlural('trend.members.expired', overview.expired)}</li>
          )}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onOpenCards}>
            {t('trend.members.openCards')}
          </Button>
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenMembers}>
            {t('trend.members.openMembers')}
          </Button>
        </div>
      </div>
    </Card>
  );
}

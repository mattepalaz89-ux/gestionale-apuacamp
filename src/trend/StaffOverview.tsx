// "Collaboratori e soglie" della pagina Andamento (redesign 2b-3): soglie D.Lgs. 36/2021 di `staff.ts`.
import type { JSX } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrency, t, tPlural } from '../i18n';
import type { StaffAnnualSummary } from '../utils/staff';
import type { staffOverview } from './overview';

export interface StaffOverviewProps {
  overview: ReturnType<typeof staffOverview>;
  onOpenStaff(): void;
}

function ThresholdBadge({ s }: { s: StaffAnnualSummary }): JSX.Element {
  if (s.thresholdStatus === 'exceeded_irpef') {
    return (
      <StatusBadge tone="danger">{t('trend.staff.over', { limit: formatCurrency(s.irpefExemptionLimit) })}</StatusBadge>
    );
  }
  if (s.thresholdStatus === 'exceeded_inps') {
    return (
      <StatusBadge tone="danger">{t('trend.staff.over', { limit: formatCurrency(s.inpsExemptionLimit) })}</StatusBadge>
    );
  }
  return (
    <StatusBadge tone="warning">
      {t('trend.staff.warning', { limit: formatCurrency(s.inpsExemptionLimit) })}
    </StatusBadge>
  );
}

export function StaffOverview({ overview, onOpenStaff }: StaffOverviewProps): JSX.Element {
  return (
    <Card title={t('trend.staff.title')}>
      <div className="flex flex-col gap-4">
        {overview.count === 0 ? (
          <p className="text-sm text-muted-foreground">{t('trend.staff.none')}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{tPlural('trend.staff.count', overview.count)}</p>
            {overview.attention.length === 0 ? (
              <div>
                <StatusBadge tone="success" icon={Check}>
                  {t('trend.staff.allOk')}
                </StatusBadge>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {overview.attention.map((s) => (
                  <li key={s.member.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 break-words text-foreground">{s.member.name}</span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-foreground">
                        {formatCurrency(s.cumulativeAnnualCompensation)}
                      </span>
                      <ThresholdBadge s={s} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <div>
          <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onOpenStaff}>
            {t('trend.staff.open')}
          </Button>
        </div>
      </div>
    </Card>
  );
}

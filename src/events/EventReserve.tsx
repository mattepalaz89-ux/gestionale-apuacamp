// Fondo cassa dell'evento (redesign 2b-1d): quota solo per il calcolo, nessun movimento in cassa.
import { useEffect, useState, type JSX } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { formatCurrency, t } from '../i18n';
import type { EventEconomics } from './EventSummary';
import { reserveToSave } from './reportForms';

export interface EventReserveProps {
  economics: EventEconomics;
  reserve: number | undefined;
  onChangeReserve(value: number): void;
}

const show = (n: number | undefined): string => (n === undefined ? '' : String(n).replace('.', ','));

export function EventReserve({ economics: e, reserve, onChangeReserve }: EventReserveProps): JSX.Element {
  // Si salva uscendo dal campo o con Invio, non a ogni tasto (scelta 20).
  const [draft, setDraft] = useState(show(reserve));
  useEffect(() => setDraft(show(reserve)), [reserve]);

  const commit = () => {
    const next = reserveToSave(draft, reserve);
    if (next === null) setDraft(show(reserve));
    else onChangeReserve(next);
  };

  const remainder = Math.max(0, e.actualAssociationRemainder);
  const rows: [string, string][] = [
    [t('events.report.reserve.collected'), formatCurrency(e.totalCollected)],
    [t('events.report.reserve.costs'), formatCurrency(-e.totalSustainedCosts)],
    [t('events.report.reserve.staff'), formatCurrency(-e.totalStaffPaid)],
  ];

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-base font-semibold text-foreground">{t('events.report.reserve.title')}</h4>
        <span className="font-semibold text-foreground tabular-nums">{formatCurrency(e.reserveFund)}</span>
      </div>
      <div className="flex flex-col gap-2">
        <Field id="input-event-reserve-fund" label={t('events.report.reserve.field')} hint={t('events.report.reserve.hint')}>
          {(c) => (
            <input
              {...c}
              type="text"
              inputMode="decimal"
              className={CONTROL_CLASS}
              value={draft}
              placeholder="0"
              onChange={(ev) => setDraft(ev.target.value)}
              onBlur={commit}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault();
                  commit();
                }
              }}
            />
          )}
        </Field>
        <Button variant="secondary" onClick={() => onChangeReserve(remainder)}>
          {t('events.report.reserve.useRemainder', { amount: formatCurrency(remainder) })}
        </Button>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-foreground tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-2 border-t border-border pt-1 font-semibold">
          <dt className="text-foreground">{t('events.report.reserve.net')}</dt>
          <dd className="text-foreground tabular-nums">{formatCurrency(e.actualAssociationRemainder)}</dd>
        </div>
      </dl>
      {e.actualAssociationRemainder < 0 && (
        <p className="flex items-start gap-1 text-sm font-medium text-warning">
          <Icon icon={AlertTriangle} />
          {t('events.report.reserve.negative', { amount: formatCurrency(-e.actualAssociationRemainder) })}
        </p>
      )}
    </section>
  );
}

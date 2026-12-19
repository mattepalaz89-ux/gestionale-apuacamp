import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { CashTransaction, StaffMember } from '../types';
import { calculateCashTotals } from '../utils/finance';
import { calculateStaffAnnualSummary } from '../utils/staff';
import { CategoryBreakdown } from './CategoryBreakdown';
import { MembersOverview } from './MembersOverview';
import { MonthlyChart } from './MonthlyChart';
import { NewYearNotice } from './NewYearNotice';
import { ReceiptsOverview } from './ReceiptsOverview';
import { RecentTransactions } from './RecentTransactions';
import { StaffOverview } from './StaffOverview';
import { TrendSummary } from './TrendSummary';
import { TrendToolbar } from './TrendToolbar';
import { monthlySeries, topCategories } from './overview';

// Redesign tappa 2b-3 — pagina Andamento (CRU-01…07, TES-02, INT-13).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]));
const noop = () => {};
const profile = {
  ...INITIAL_ASSOCIATION_PROFILE,
  activeYear: 2027,
  initialFundPaypal: 0,
  customPaymentAccounts: [{ id: 'acc-1', name: 'Carta prepagata', initialBalance: 30 }],
};
const tx = (over: Partial<CashTransaction>): CashTransaction =>
  ({
    id: Math.random().toString(36).slice(2),
    date: '2027-03-05',
    description: 'x',
    category: 'Evento',
    method: 'Bonifico',
    income: 0,
    expense: 0,
    ...over,
  }) as CashTransaction;

describe('TrendSummary', () => {
  const txs = [tx({ income: 200 }), tx({ income: 50 }), tx({ expense: 300, category: 'Marketing' })];
  const totals = calculateCashTotals(txs, 100, 60, 40, {
    initialPaypal: 0,
    customPaymentAccounts: profile.customPaymentAccounts,
  });
  const html = renderToStaticMarkup(
    <TrendSummary
      totals={totals}
      year={2027}
      incomeCount={2}
      pending={{ amount: 80, bookings: 2, unpaidCards: 1 }}
      onOpenCash={noop}
      onOpenToday={noop}
      onShowMovements={noop}
    />,
  );
  const all = text(html);

  it('saldo attuale con i conti, entrate, uscite con la differenza col segno', () => {
    assert.match(all, /Saldo attuale 80,00 €/);
    assert.match(all, /Carta prepagata 30,00 €/);
    assert.match(all, /Entrate 2027 250,00 € 2 movimenti/);
    assert.match(all, /Uscite 2027 300,00 € Differenza −50,00 €/);
  });

  it('da incassare con i due conteggi e i pulsanti con la destinazione', () => {
    assert.match(all, /Da incassare 80,00 € 2 saldi di eventi · 1 tessera da saldare/);
    assert.deepEqual(buttons(html), ['Apri la Cassa', 'Vedi le entrate', 'Vedi le uscite', "Vedi cosa c'è da fare"]);
  });
});

describe('MonthlyChart', () => {
  it('dodici mesi, il mese in evidenza e i movimenti senza data', () => {
    const { months, undated } = monthlySeries(
      [
        tx({ date: '2027-03-05', income: 120 }),
        tx({ date: '10/03/2027', expense: 40 }),
        tx({ date: 'boh', income: 5 }),
      ],
      2027,
    );
    const html = renderToStaticMarkup(<MonthlyChart year={2027} months={months} undated={undated} focus={3} />);
    assert.equal((html.match(/<li/g) || []).length, 12);
    assert.match(text(html), /Marzo 2027: entrate 120,00 € · uscite 40,00 €/);
    const current = html.match(/<li[^>]*aria-current="date"[^>]*>([\s\S]*?)<\/li>/);
    assert.ok(current);
    assert.match(text(current[1]), /^Mar/);
    assert.match(text(html), /1 movimento senza una data valida non è nel grafico/);
    assert.doesNotMatch(html, /NaN/);
  });

  it('anno vuoto: una frase, nessuna barra', () => {
    const { months } = monthlySeries([], 2027);
    const html = renderToStaticMarkup(<MonthlyChart year={2027} months={months} undated={0} focus={1} />);
    assert.match(text(html), /Nessun movimento nel 2027/);
    assert.doesNotMatch(html, /<li/);
  });
});

describe('CategoryBreakdown', () => {
  const txs = [
    tx({ expense: 60, category: 'Evento' }),
    tx({ expense: 40, category: 'Tasse e Formalità' }),
    tx({ income: 10 }),
  ];
  it("all'apertura le uscite, con nomi leggibili e percentuali", () => {
    const html = renderToStaticMarkup(
      <CategoryBreakdown year={2027} income={topCategories(txs, 'income')} expense={topCategories(txs, 'expense')} />,
    );
    assert.match(html, /aria-pressed="true"[^>]*>[\s\S]*?Uscite/);
    assert.match(text(html), /Evento 60,00 € 60%/);
    assert.match(text(html), /Tasse e formalità 40,00 € 40%/);
  });

  it('senza movimenti di quel tipo: una frase', () => {
    const html = renderToStaticMarkup(<CategoryBreakdown year={2027} income={[]} expense={[]} />);
    assert.match(text(html), /Nessuna uscita nel 2027/);
  });
});

describe('MembersOverview', () => {
  it('soci, tipi di tessera, in scadenza e scadute', () => {
    const html = renderToStaticMarkup(
      <MembersOverview
        overview={{
          total: 12,
          byType: [
            { type: 'Base', label: 'Base', count: 7 },
            { type: 'Summer', label: 'Estate', count: 3 },
            { type: 'Gold', label: 'Gold', count: 2 },
            { type: 'Platinum', label: 'Platinum', count: 0 },
          ],
          expiring: 3,
          expired: 1,
        }}
        onOpenCards={noop}
        onOpenMembers={noop}
      />,
    );
    const all = text(html);
    assert.match(all, /12 soci/);
    assert.match(all, /Estate 3/);
    assert.match(all, /3 tessere scadono entro 30 giorni/);
    assert.match(all, /1 tessera scaduta/);
    assert.deepEqual(buttons(html), ['Apri Tessere', 'Apri Soci']);
  });
});

describe('StaffOverview', () => {
  const person = (name: string, extra = 0) =>
    ({ id: name, name, role: 'Istruttore', otherAssociationsCompensation: extra }) as StaffMember;
  const pay = (staffId: string, expense: number) => tx({ category: 'Staff', staffId, expense, date: '2027-02-01' });
  const summary = (name: string, amount: number, extra = 0) =>
    calculateStaffAnnualSummary(person(name, extra), [pay(name, amount)], 2027);

  it('le tre etichette delle soglie', () => {
    const html = renderToStaticMarkup(
      <StaffOverview
        overview={{
          count: 4,
          attention: [summary('Irene', 16000), summary('Bruno', 100, 5000), summary('Anna', 4100)],
        }}
        onOpenStaff={noop}
      />,
    );
    const all = text(html);
    assert.match(all, /4 collaboratori/);
    assert.match(all, /Irene 16\.000,00 € Oltre 15\.000,00 €/);
    assert.match(all, /Bruno 5100,00 € Oltre 5000,00 €/);
    assert.match(all, /Anna 4100,00 € Vicino a 5000,00 €/);
    assert.deepEqual(buttons(html), ['Apri Staff e compensi']);
  });

  it('tutti sotto le soglie, oppure nessun collaboratore', () => {
    assert.match(
      text(renderToStaticMarkup(<StaffOverview overview={{ count: 2, attention: [] }} onOpenStaff={noop} />)),
      /Tutti sotto le soglie/,
    );
    assert.match(
      text(renderToStaticMarkup(<StaffOverview overview={{ count: 0, attention: [] }} onOpenStaff={noop} />)),
      /Nessun collaboratore registrato/,
    );
  });
});

describe('ReceiptsOverview', () => {
  it('emesse, totale e annullate', () => {
    const html = renderToStaticMarkup(
      <ReceiptsOverview year={2027} overview={{ issued: 3, amount: 150, cancelled: 1 }} onOpenRegistry={noop} />,
    );
    assert.match(text(html), /Ricevute 2027 3 ricevute emesse · 150,00 € 1 annullata/);
    assert.deepEqual(buttons(html), ['Apri il registro']);
  });
});

describe('RecentTransactions', () => {
  it('date e nomi leggibili, importo col segno', () => {
    const html = renderToStaticMarkup(
      <RecentTransactions
        transactions={[tx({ date: '2027-05-15', description: 'Quota Rossi', income: 120, method: 'Pagam Online' })]}
        onOpenCash={noop}
      />,
    );
    assert.match(text(html), /Quota Rossi 15\/05\/2027 · Evento · Pagamento online \+120,00 €/);
    assert.deepEqual(buttons(html), ['Tutti i movimenti']);
  });

  it('vuoto', () => {
    assert.match(
      text(renderToStaticMarkup(<RecentTransactions transactions={[]} onOpenCash={noop} />)),
      /Nessun movimento registrato/,
    );
  });
});

describe('NewYearNotice e TrendToolbar', () => {
  it('anno pronto con modello Excel e Soci', () => {
    const html = renderToStaticMarkup(<NewYearNotice year={2027} onDownloadTemplate={noop} onOpenMembers={noop} />);
    assert.match(text(html), /Anno 2027 pronto: importa l'elenco dei soci o registra i primi movimenti\./);
    assert.deepEqual(buttons(html), ['Scarica il modello Excel dei soci', 'Vai a Soci']);
  });

  it('"Esporta contabilità" con il suo id', () => {
    const html = renderToStaticMarkup(<TrendToolbar onExportExcel={noop} />);
    assert.match(html, /id="btn-trend-export-excel"/);
    assert.deepEqual(buttons(html), ['Esporta contabilità']);
  });
});

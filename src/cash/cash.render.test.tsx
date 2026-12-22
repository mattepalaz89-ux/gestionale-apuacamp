import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { EventItem, Member, StaffMember } from '../types';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { TransactionPanel } from './TransactionPanel';
import { CashHeader, cashMenuItems, type CashHeaderProps } from './CashHeader';
import { newTransactionForm } from './transactionForm';

// Redesign tappa 2b-2a — pannello "Registra incasso / spesa" e testata della Cassa (CAS-01…10, 18).

const text = (fragment: string): string =>
  fragment.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const labels = (html: string) => [...html.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)].map((m) => text(m[1]));
const noop = () => {};
const today = '2027-03-15';
const profile = { ...INITIAL_ASSOCIATION_PROFILE, activeYear: 2027 };
const members = [{ id: 'm-1', childName: 'Anna Rossi', membershipCardNumber: 'T-9' } as Member];
const staff = [{ id: 's-1', name: 'Giulia Guida', role: 'Guida' } as StaffMember];
const events = [{ id: 'ev-1', name: 'Rifugio', date: '2027-05-15' } as EventItem];

const panel = (initial = newTransactionForm('income', today), p = profile, onOpenAsStaffPayment?: () => void) =>
  renderToStaticMarkup(
    <TransactionPanel
      open
      initial={initial}
      today={today}
      profile={p}
      members={members}
      staff={staff}
      events={events}
      onSubmit={noop}
      onClose={noop}
      onOpenAsStaffPayment={onOpenAsStaffPayment}
    />,
  );

describe('TransactionPanel', () => {
  it('incasso: quattro campi visibili, "Altri dettagli" chiuso, id conservato', () => {
    const html = panel();
    assert.match(html, /<h2[^>]*>Registra incasso<\/h2>/);
    assert.deepEqual(labels(html), ['Importo (€)', 'Categoria', 'Canale', 'Causale']);
    assert.match(html, /id="input-cashflow-new-amount"/);
    assert.match(html, /aria-expanded="false"[^>]*>[\s\S]*?Altri dettagli/);
    assert.doesNotMatch(html, /select-cashflow-new-event/);
    assert.match(html, /aria-pressed="true"[^>]*>[\s\S]*?Entrata/);
    assert.match(html, /type="submit"[^>]*>[\s\S]*?Registra incasso/);
    assert.match(html, />Annulla</);
  });

  it('i nomi delle categorie e dei canali sono leggibili, i valori quelli di oggi', () => {
    const html = panel();
    assert.match(html, /<option value="Bandi e Fondi Pubbl">Bandi e fondi pubblici<\/option>/);
    assert.match(html, /<option value="Pagam Online">Pagamento online<\/option>/);
  });

  it('spesa: titolo e pulsante "Registra spesa", Uscita scelta', () => {
    const html = panel(newTransactionForm('expense', today));
    assert.match(html, /<h2[^>]*>Registra spesa<\/h2>/);
    assert.match(html, /aria-pressed="true"[^>]*>[\s\S]*?Uscita/);
    assert.match(html, /type="submit"[^>]*>[\s\S]*?Registra spesa/);
  });

  it('spesa Staff: niente collaboratore e tipo qui, ma «Apri come compenso» (pacchetto E-3)', () => {
    const initial = { ...newTransactionForm('expense', today), category: 'Staff' as const, relatedEventId: 'ev-1' };
    const html = panel(initial, profile, noop);
    assert.match(html, /aria-expanded="true"/);
    assert.deepEqual(labels(html).slice(4), ['Data', 'Socio', 'Evento']);
    assert.doesNotMatch(html, /Giulia Guida/);
    assert.match(html, /id="btn-cashflow-open-staff-pay"[^>]*>[\s\S]*?Apri come compenso/);
    assert.doesNotMatch(panel({ ...initial, type: 'income' }, profile, noop), /btn-cashflow-open-staff-pay/);
    assert.doesNotMatch(panel({ ...initial, category: 'Evento' }, profile, noop), /btn-cashflow-open-staff-pay/);
    assert.match(html, /id="select-cashflow-new-event"/);
    assert.match(html, /Rifugio \(15\/05\/2027\)/);
  });

  it('Paypal su spesa: campo Conto con l’etichetta delle uscite PayPal', () => {
    const initial = { ...newTransactionForm('expense', today), method: 'Paypal' as const, accountId: 'banca', relatedEventId: 'ev-1' };
    const html = panel(initial);
    assert.ok(labels(html).includes('Conto da cui esce la spesa PayPal'));
  });
});

const headerProps = (over: Partial<CashHeaderProps> = {}): CashHeaderProps => ({
  profile,
  duplicateCount: 0,
  receiptsCount: 3,
  busy: false,
  canZero: true,
  onAddIncome: noop,
  onAddExpense: noop,
  onOpenDuplicates: noop,
  onExportExcel: noop,
  onExportCsv: noop,
  onImportFile: noop,
  onDownloadTemplate: noop,
  onSyncSheet: noop,
  onOpenReceiptsRegistry: noop,
  onArchiveYear: noop,
  onEditFunds: noop,
  onZero: noop,
  ...over,
});

describe('CashHeader', () => {
  it('azione primaria con l’id di oggi, "Registra spesa" e "Altro"', () => {
    const html = renderToStaticMarkup(<CashHeader {...headerProps()} />);
    assert.match(html, /id="btn-cashflow-add-transaction"[^>]*>[\s\S]*?Registra incasso/);
    assert.match(html, /id="btn-cashflow-add-expense"[^>]*>[\s\S]*?Registra spesa/);
    assert.match(html, />Altro</);
    assert.doesNotMatch(html, /btn-cashflow-toggle-import-drawer|btn-cashflow-undo|btn-cashflow-redo/);
  });

  it('menu Altro: tutte le funzioni del cassetto, duplicati con il loro id', () => {
    const items = cashMenuItems(headerProps());
    assert.deepEqual(
      items.map((i) => i.label),
      [
        'Controlla duplicati',
        'Esporta contabilità Excel',
        'Esporta i movimenti mostrati (CSV)',
        'Importa movimenti da Excel',
        'Importa e sostituisci i movimenti',
        'Scarica modello vuoto',
        'Salva su Google Sheets',
        'Registro ricevute (3)',
        'Fondo iniziale e conti',
        'Archivia anno 2027',
        'Azzera cassa 2027',
      ],
    );
    assert.equal(items[0].domId, 'btn-cashflow-open-duplicates-modal');
    assert.equal(items.at(-1)?.tone, 'danger');
  });

  it('con duplicati, foglio già creato e operazione Google in corso', () => {
    const items = cashMenuItems(
      headerProps({
        duplicateCount: 2,
        busy: true,
        profile: { ...profile, accountingGoogleSheetId: 'sh-1', accountingGoogleSheetUrl: 'https://docs.google.com/x' },
      }),
    );
    const labelsOf = items.map((i) => i.label);
    assert.equal(labelsOf[0], 'Controlla duplicati (2)');
    assert.ok(labelsOf.includes('Aggiorna Google Sheets'));
    assert.ok(labelsOf.includes('Apri il foglio Google'));
    assert.equal(items.find((i) => i.label === 'Aggiorna Google Sheets')?.disabled, true);
  });

  it('senza movimenti né fondo niente "Azzera cassa"; senza le pagine collegate niente voci vuote', () => {
    const items = cashMenuItems(
      headerProps({ canZero: false, onOpenDuplicates: undefined, onOpenReceiptsRegistry: undefined, onArchiveYear: undefined }),
    );
    const labelsOf = items.map((i) => i.label);
    assert.ok(!labelsOf.some((l) => /Azzera|duplicati|Registro|Archivia/.test(l)));
  });
});

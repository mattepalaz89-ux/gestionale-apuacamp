import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CashTransaction, IssuedReceipt } from '../types';
import { ReceiptsHeader, receiptsMenuItems } from './ReceiptsHeader';
import { NO_RECEIPT_FILTERS, ReceiptsFilterBar } from './ReceiptsFilterBar';
import { ReceiptsList, receiptRowMenuItems, type ReceiptRowHandlers } from './ReceiptsList';
import { CancelReceiptForm, NewReceiptForm, NumberingRulesForm } from './ReceiptForms';
import { EditPaperReceiptForm, PaperReceiptsForm } from './PaperReceiptsForm';

// Redesign tappa 2b-7 — pagina Ricevute.

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const handlers: ReceiptRowHandlers = { onReopen: noop, onResend: noop, onCancel: noop, onComplete: noop };

const rc = (over: Partial<IssuedReceipt>): IssuedReceipt => ({
  id: 'r1',
  year: 2027,
  progressive: 1,
  number: '1/2027',
  issueDate: '2027-05-15',
  status: 'emessa',
  payerName: 'Anna Rossi',
  payerFiscalCode: 'RSSNNA80A41F023X',
  participantName: 'Mario Rossi',
  description: 'Quota campo estivo',
  amount: 120,
  paymentMethod: 'Bonifico',
  ...over,
});

describe('ReceiptsHeader', () => {
  it('"Nuova ricevuta" e in Altro ricevute cartacee, esporta, regole 730 e modelli', () => {
    const p = { onNewReceipt: noop, onExport: noop, onOpenRules: noop, onOpenTemplates: noop, onOpenPaper: noop };
    assert.match(text(renderToStaticMarkup(<ReceiptsHeader {...p} />)), /Nuova ricevuta/);
    assert.deepEqual(
      receiptsMenuItems(p).map((i) => i.label),
      [
        'Registra ricevute cartacee',
        'Esporta il registro (.xlsx)',
        'Numerazione e regole 730',
        'Modelli, timbro e firma',
      ],
    );
  });
});

describe('ReceiptsFilterBar', () => {
  it('ricerca, anno e stato; "Togli i filtri" solo con un filtro attivo', () => {
    const plain = text(
      renderToStaticMarkup(<ReceiptsFilterBar filters={NO_RECEIPT_FILTERS} years={[2027, 2026]} onChange={noop} />),
    );
    assert.match(plain, /Tutti gli anni 2027 2026/);
    assert.match(plain, /Emesse e annullate Solo emesse Solo annullate/);
    assert.doesNotMatch(plain, /Togli i filtri/);
    const filtered = renderToStaticMarkup(
      <ReceiptsFilterBar filters={{ ...NO_RECEIPT_FILTERS, status: 'annullata' }} years={[2027]} onChange={noop} />,
    );
    assert.match(text(filtered), /Togli i filtri/);
  });
});

describe('ReceiptsList', () => {
  const base = { isDesktop: true, limit: 50, onShowMore: noop, handlers, onClearFilters: noop, onNewReceipt: noop };

  it('riga: numero, data 15/05/2027, pagante, partecipante, causale, importo, stato e "Riapri PDF"', () => {
    const html = text(renderToStaticMarkup(<ReceiptsList {...base} rows={[rc({})]} total={1} />));
    for (const s of [
      '1/2027',
      '15/05/2027',
      'Anna Rossi',
      'Per Mario Rossi',
      'Quota campo estivo',
      'Emessa',
      'Riapri PDF',
    ]) {
      assert.ok(html.includes(s), s);
    }
  });

  it('annullata: stato, motivo e niente "Annulla ricevuta" nel menu', () => {
    const r = rc({ status: 'annullata', cancelReason: 'Importo errato' });
    const html = text(renderToStaticMarkup(<ReceiptsList {...base} isDesktop={false} rows={[r]} total={1} />));
    assert.match(html, /Annullata/);
    assert.match(html, /Motivo: Importo errato/);
    assert.deepEqual(
      receiptRowMenuItems(r, handlers).map((i) => i.id),
      ['resend'],
    );
    assert.deepEqual(
      receiptRowMenuItems(rc({ driveUrl: 'https://drive.example/1' }), handlers).map((i) => i.id),
      ['resend', 'drive', 'cancel'],
    );
  });

  it('registro vuoto: invito a "Nuova ricevuta"; filtri senza risultati: "Togli i filtri"', () => {
    assert.match(
      text(renderToStaticMarkup(<ReceiptsList {...base} rows={[]} total={0} />)),
      /Nessuna ricevuta .* Nuova ricevuta/,
    );
    assert.match(text(renderToStaticMarkup(<ReceiptsList {...base} rows={[]} total={3} />)), /Togli i filtri/);
  });

  it('oltre 50: "Mostra altre"', () => {
    const rows = Array.from({ length: 60 }, (_, i) => rc({ id: 'r' + i, progressive: i + 1, number: `${i + 1}/2027` }));
    assert.match(
      text(renderToStaticMarkup(<ReceiptsList {...base} rows={rows} total={60} />)),
      /50 di 60 Mostra altre 10/,
    );
  });
});

describe('Finestre', () => {
  it('annullamento: motivo obbligatorio', () => {
    const html = renderToStaticMarkup(<CancelReceiptForm receipt={rc({})} onSubmit={noop} onCancel={noop} />);
    assert.match(html, /id="input-receipt-cancel-reason"[^>]*required/);
    assert.match(text(html), /Annulla la ricevuta/);
  });

  it('nuova ricevuta: socio o incasso in cassa', () => {
    const tx: CashTransaction = {
      id: 't1',
      date: '2027-03-01',
      category: 'Quote eventi' as CashTransaction['category'],
      income: 80,
      expense: null,
      method: 'Bonifico',
      description: 'Quota Lia',
    };
    const html = text(
      renderToStaticMarkup(
        <NewReceiptForm members={[]} transactions={[tx]} receipts={[]} onSubmit={noop} onCancel={noop} />,
      ),
    );
    assert.match(html, /Per chi è la ricevuta Socio Incasso in cassa/);
    assert.match(html, /Apri la ricevuta/);
  });

  it('regole 730: esempio del numero con il formato scritto', () => {
    const html = text(
      renderToStaticMarkup(
        <NumberingRulesForm
          initial={{ format: 'R-{n}/{anno}', minAge: '5', maxAge: '18', maxAmount: '210' }}
          year={2027}
          onSubmit={noop}
          onCancel={noop}
        />,
      ),
    );
    assert.match(html, /Esempio: R-1\/2027/);
    assert.match(html, /Salva le regole/);
  });
});

describe('Ricevute su carta (pacchetto E-1)', () => {
  const base = { isDesktop: true, limit: 50, onShowMore: noop, handlers, onClearFilters: noop, onNewReceipt: noop };
  const paper = rc({
    paper: true,
    payerName: '',
    payerFiscalCode: undefined,
    participantName: undefined,
    description: '',
    amount: 0,
    issueDate: '',
    paymentMethod: 'Contanti',
  });

  it('riga: «Su carta», «A chi: non indicato», importo non indicato, «Completa i dati» al posto di «Riapri PDF»', () => {
    for (const isDesktop of [true, false]) {
      const html = renderToStaticMarkup(<ReceiptsList {...base} isDesktop={isDesktop} rows={[paper]} total={1} />);
      const plain = text(html);
      for (const s of ['1/2027', 'Su carta', 'A chi: non indicato', 'Importo non indicato', 'Completa i dati']) {
        assert.ok(plain.includes(s), `${s} (${isDesktop})`);
      }
      assert.ok(!plain.includes('Riapri PDF'));
      assert.ok(!plain.includes('0,00'));
      assert.ok(!plain.includes('Pagamento: Contanti'));
      assert.match(html, /aria-label="Completa i dati della ricevuta 1\/2027"/);
    }
  });

  it('menu della riga: niente «Reinvia email»; su carta annullata nessun menu', () => {
    assert.deepEqual(
      receiptRowMenuItems(paper, handlers).map((i) => i.id),
      ['cancel'],
    );
    const cancelled = { ...paper, status: 'annullata' as const };
    assert.deepEqual(receiptRowMenuItems(cancelled, handlers), []);
    const html = renderToStaticMarkup(<ReceiptsList {...base} rows={[cancelled]} total={1} />);
    assert.ok(!html.includes('Altre azioni per la ricevuta'));
  });

  it('pannello: numeri (obbligatori) con il prossimo numero libero, anno, dati facoltativi e casella della Cassa', () => {
    const html = renderToStaticMarkup(
      <PaperReceiptsForm
        receipts={[rc({ progressive: 4, number: '4/2027' })]}
        activeYear={2027}
        numberFormat="{n}/{anno}"
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    const plain = text(html);
    for (const s of [
      'Scrivo i numeri',
      'Carico un Excel',
      'Numeri delle ricevute (obbligatorio)',
      'Il prossimo numero libero del 2027 è 5/2027',
      'Anno (obbligatorio)',
      'Ricevuto da',
      'Importo di ciascuna ricevuta',
      "Registra anche l'entrata in Cassa",
      'Registra le ricevute',
    ]) {
      assert.ok(plain.includes(s), s);
    }
    assert.match(html, /id="input-paper-add-to-cash"(?![^>]*checked)/);
  });

  it('«Completa i dati»: campi già compilati con quello che si sa', () => {
    const html = renderToStaticMarkup(
      <EditPaperReceiptForm
        receipt={{ ...paper, payerName: 'Lia Neri', amount: 12.5 }}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(html, /value="Lia Neri"/);
    assert.match(html, /value="12,5"/);
    assert.match(text(html), /Il numero non cambia/);
  });
});

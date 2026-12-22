import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AssociationProfile, CashTransaction, Member, StaffMember } from '../types';
import { calculateStaffAnnualSummary, DEFAULT_STAFF_THRESHOLDS } from '../utils/staff';
import { StaffCards, staffCardMenuItems, type StaffCardHandlers } from './StaffCards';
import { StaffPayments } from './StaffPayments';
import { LegacyLinkForm, StaffMemberForm, StaffPaymentForm } from './StaffForms';
import { emptyPaymentForm, emptyStaffForm } from './staffPage';

// Redesign tappa 2b-9 — pagina Staff e compensi.

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const anna: StaffMember = {
  id: 'st-1',
  name: 'Anna Bianchi',
  role: 'Istruttrice',
  otherAssociationsCompensation: 1000,
};
const tx = (over: Partial<CashTransaction>): CashTransaction =>
  ({
    id: 't1',
    date: '2027-03-01',
    category: 'Staff',
    method: 'Bonifico',
    income: null,
    expense: 3000,
    description: 'Anna Bianchi - Compenso',
    staffId: 'st-1',
    staffPaymentKind: 'compenso_sportivo',
    ...over,
  }) as CashTransaction;
const summary = calculateStaffAnnualSummary(anna, [tx({})], 2027, DEFAULT_STAFF_THRESHOLDS);
const handlers: StaffCardHandlers = { onPay: noop, onShowPayments: noop, onEdit: noop, onDelete: noop };
const profile = { name: 'ASD', activeYear: 2027 } as AssociationProfile;

describe('StaffCards', () => {
  it('scheda: stato delle soglie, barra INPS, nostra ASD e altre ASD, ultimo pagamento 01/03/2027', () => {
    const html = renderToStaticMarkup(<StaffCards summaries={[summary]} handlers={handlers} />);
    const s = text(html);
    assert.match(s, /Anna Bianchi/);
    assert.match(s, /Vicino alla soglia INPS/);
    assert.match(s, /Soglia INPS: 4\.?000,00 € su 5\.?000,00 €/);
    assert.match(html, /role="progressbar"[^>]*aria-valuenow="80"/);
    assert.match(s, /Lavoro sportivo da noi \(2027\) 3\.?000,00 €/);
    assert.match(s, /Altre ASD \(2027\) 1\.?000,00 €/);
    assert.match(s, /Partita IVA 0,00 € Rimborsi spese 0,00 €/);
    assert.match(s, /Ultimo pagamento: 01\/03\/2027 · 1 pagamento/);
    assert.match(html, /aria-label="Altre azioni per Anna Bianchi"/);
  });

  it('menu della scheda e stato vuoto', () => {
    assert.deepEqual(
      staffCardMenuItems(summary, handlers).map((i) => i.label),
      ['Registra compenso', 'Mostra i pagamenti', 'Modifica', 'Elimina'],
    );
    assert.match(text(renderToStaticMarkup(<StaffCards summaries={[]} handlers={handlers} />)), /Nessun collaboratore/);
  });
});

describe('StaffPayments', () => {
  const props = { staff: [anna], staffId: 'ALL', onStaffId: noop, limit: 50, onShowMore: noop, onQuietanza: noop, onEdit: noop };
  it('computer: tabella con tipo, canale, importo e «Quietanza»', () => {
    const html = renderToStaticMarkup(<StaffPayments {...props} rows={[tx({})]} isDesktop />);
    assert.match(html, /<table/);
    const s = text(html);
    assert.match(
      s,
      /01\/03\/2027 Anna Bianchi - Compenso Collegato a Anna Bianchi Lavoro sportivo Bonifico 3\.?000,00 € Quietanza/,
    );
    assert.match(html, /aria-label="Quietanza del 01\/03\/2027 per Anna Bianchi"/);
    assert.match(html, /aria-label="Modifica il compenso del 01\/03\/2027 di Anna Bianchi"/);
  });
  it('telefono: lista senza tabella; 50 alla volta', () => {
    const rows = Array.from({ length: 51 }, (_, i) => tx({ id: `t${i}` }));
    const html = renderToStaticMarkup(<StaffPayments {...props} rows={rows} isDesktop={false} />);
    assert.doesNotMatch(html, /<table/);
    assert.equal(html.match(/data-testid="staff-payment-/g)?.length, 50);
    assert.match(text(html), /Mostra altri 1/);
  });
});

describe('pannelli', () => {
  it("collaboratore: campi e compensi presso altre ASD dell'anno", () => {
    const s = text(
      renderToStaticMarkup(<StaffMemberForm initial={emptyStaffForm()} year={2027} onSubmit={noop} onCancel={noop} />),
    );
    for (const label of [
      'Nome e cognome',
      'Ruolo',
      'Codice fiscale',
      'Telefono',
      'Email',
      'Compensi presso altre ASD nel 2027 (€)',
    ]) {
      assert.ok(s.includes(label), label);
    }
  });

  it('compenso: soglie dal vivo del collaboratore scelto', () => {
    const html = renderToStaticMarkup(
      <StaffPaymentForm
        initial={{ ...emptyPaymentForm('st-1', profile, '2027-03-10'), amount: '200' }}
        staff={[anna]}
        summaries={[summary]}
        thresholds={DEFAULT_STAFF_THRESHOLDS}
        profile={profile}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    const s = text(html);
    assert.match(s, /Soglie 2027 di Anna Bianchi/);
    assert.match(s, /Dopo questo pagamento: 4\.?200,00 €/);
    assert.match(s, /Supera il 80% della soglia INPS/);
    assert.match(html, /value="2027-03-10"/);
  });

  it('pagamenti vecchi: tutti spuntati, con il collaboratore e il tipo', () => {
    const html = renderToStaticMarkup(
      <LegacyLinkForm
        matches={[
          { transaction: tx({ id: 'old', staffId: undefined }), staffMember: anna, inferredKind: 'partita_iva' },
        ]}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(html, /checked=""/);
    assert.match(text(html), /Anna Bianchi · Partita IVA/);
    assert.match(text(html), /Collega \(1\)/);
  });
});

describe('scheda «Compenso» (pacchetto E-3)', () => {
  const sara: StaffMember = { id: 'st-2', name: 'Sara Ferrari', role: 'Guida', defaultPaymentKind: 'partita_iva' };
  const both = [anna, sara];
  const summaries = both.map((m) => calculateStaffAnnualSummary(m, [tx({})], 2027, DEFAULT_STAFF_THRESHOLDS));
  const form = (initial: ReturnType<typeof emptyPaymentForm>, extra: Partial<Parameters<typeof StaffPaymentForm>[0]> = {}) =>
    renderToStaticMarkup(
      <StaffPaymentForm
        initial={initial}
        staff={both}
        summaries={summaries}
        thresholds={DEFAULT_STAFF_THRESHOLDS}
        profile={profile}
        events={[{ id: 'ev-1', name: 'Rifugio', date: '2027-05-15' }]}
        onSubmit={noop}
        onCancel={noop}
        {...extra}
      />,
    );

  it('Sara (di solito Partita IVA): tipo già scelto, non conta nella soglia', () => {
    const html = form({ ...emptyPaymentForm('st-2', profile, '2027-03-10', both), amount: '300' });
    assert.match(html, /id="input-staff-pay-kind-partita_iva"[^>]*checked=""|checked=""[^>]*id="input-staff-pay-kind-partita_iva"/);
    const s = text(html);
    assert.match(s, /Lavoro sportivo Partita IVA Rimborso spese/);
    assert.match(s, /Non conta nella soglia\./);
    assert.doesNotMatch(s, /Dopo questo pagamento/);
    assert.doesNotMatch(s, /Di solito:/);
    assert.match(s, /Importo versato \(€\)/);
    assert.match(s, /Dettagli \/ causale/);
    assert.doesNotMatch(s, /netto/i);
  });

  it('tipo diverso dal solito: una riga «Di solito: …»', () => {
    const s = text(form({ ...emptyPaymentForm('st-2', profile, '2027-03-10', both), kind: 'compenso_sportivo', amount: '300' }));
    assert.match(s, /Di solito: Partita IVA\./);
    assert.match(s, /Dopo questo pagamento: 300,00 € su 5\.?000,00 €/);
    const refund = text(form({ ...emptyPaymentForm('st-2', profile, '2027-03-10', both), kind: 'rimborso_spese' }));
    assert.doesNotMatch(refund, /Di solito:/);
  });

  it('evento scelto e «Usa il resto»; in modifica «Salva le modifiche»', () => {
    const html = form({ ...emptyPaymentForm('st-1', profile, '2027-03-10', both), eventId: 'ev-1' }, { suggestedAmount: 120 });
    assert.match(html, /<option value="ev-1" selected="">/);
    assert.match(text(html), /Usa il resto dell’evento \(120,00 €\)/);
    const edit = form(emptyPaymentForm('st-1', profile, '2027-03-10', both), { mode: 'edit' });
    assert.match(edit, /id="btn-staff-pay-save"[^>]*>[\s\S]*?Salva le modifiche/);
  });

  it('collaboratore: «Pagato di solito con»', () => {
    const s = renderToStaticMarkup(
      <StaffMemberForm initial={emptyStaffForm()} year={2027} onSubmit={noop} onCancel={noop} />,
    );
    assert.match(s, /id="select-staff-default-kind"/);
    assert.match(text(s), /Pagato di solito con/);
  });
});

describe('collaboratore collegato al socio (pacchetto E-4)', () => {
  const socio = {
    id: 'm-1',
    childName: 'Anna Bianchi',
    membershipCardNumber: '42',
    isPaid: true,
    cardIssueDate: '2027-01-01',
    expiryDate: '2027-08-31',
  } as Member;

  it('modulo: «Socio collegato» in cima, con la ricerca; «Note o appunti»', () => {
    const html = renderToStaticMarkup(
      <StaffMemberForm initial={emptyStaffForm()} year={2027} members={[socio]} onSubmit={noop} onCancel={noop} />,
    );
    const s = text(html);
    assert.ok(s.indexOf('Socio collegato') < s.indexOf('Nome e cognome'));
    assert.match(s, /Nome, codice fiscale, telefono ed email arrivano dal socio\./);
    assert.match(html, /id="input-staff-member"[^>]*role="combobox"|role="combobox"[^>]*id="input-staff-member"/);
    assert.match(s, /Note o appunti/);
    assert.doesNotMatch(s, /autocertificazione/);
  });

  it('scheda: «Tessera n. 42» se collegato; altrimenti «Collega a un socio» nel menu', () => {
    const s = text(renderToStaticMarkup(<StaffCards summaries={[summary]} handlers={handlers} linkedCards={{ 'st-1': '42' }} />));
    assert.match(s, /Istruttrice · Tessera n\. 42/);
    assert.deepEqual(
      staffCardMenuItems(summary, handlers, false).map((i) => i.label),
      ['Registra compenso', 'Mostra i pagamenti', 'Modifica', 'Collega a un socio', 'Elimina'],
    );
  });

  it('compenso di lavoro sportivo: riga sulla tessera; con Partita IVA niente', () => {
    const linked = { ...anna, memberId: 'm-1' };
    const form = (kind: 'compenso_sportivo' | 'partita_iva', date: string) =>
      text(
        renderToStaticMarkup(
          <StaffPaymentForm
            initial={{ ...emptyPaymentForm('st-1', profile, date), kind }}
            staff={[linked]}
            summaries={[summary]}
            thresholds={DEFAULT_STAFF_THRESHOLDS}
            profile={profile}
            members={[socio]}
            onSubmit={noop}
            onCancel={noop}
          />,
        ),
      );
    assert.match(form('compenso_sportivo', '2027-09-10'), /Tessera scaduta il 31\/08\/2027\./);
    assert.doesNotMatch(form('compenso_sportivo', '2027-05-10'), /Tessera/);
    assert.doesNotMatch(form('partita_iva', '2027-09-10'), /Tessera scaduta/);
  });
});

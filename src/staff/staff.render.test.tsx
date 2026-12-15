import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AssociationProfile, CashTransaction, StaffMember } from '../types';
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
    assert.match(s, /Nostra ASD \(2027\) 3\.?000,00 €/);
    assert.match(s, /Altre ASD \(2027\) 1\.?000,00 €/);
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
  const props = { staff: [anna], staffId: 'ALL', onStaffId: noop, limit: 50, onShowMore: noop, onQuietanza: noop };
  it('computer: tabella con tipo, canale, importo e «Quietanza»', () => {
    const html = renderToStaticMarkup(<StaffPayments {...props} rows={[tx({})]} isDesktop />);
    assert.match(html, /<table/);
    const s = text(html);
    assert.match(
      s,
      /01\/03\/2027 Anna Bianchi - Compenso Collegato a Anna Bianchi Lavoro sportivo Bonifico 3\.?000,00 € Quietanza/,
    );
    assert.match(html, /aria-label="Quietanza del 01\/03\/2027 per Anna Bianchi"/);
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
          { transaction: tx({ id: 'old', staffId: undefined }), staffMember: anna, inferredKind: 'servizi_guida' },
        ]}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(html, /checked=""/);
    assert.match(text(html), /Anna Bianchi · Servizi di guida/);
    assert.match(text(html), /Collega \(1\)/);
  });
});

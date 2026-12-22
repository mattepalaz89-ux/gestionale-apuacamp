import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AssociationProfile, CashTransaction, StaffMember } from '../types';
import { StaffPaymentPanel, type StaffPaymentPanelProps } from './StaffPaymentPanel';

// Pacchetto E-3 — la scheda unica «Compenso».

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const anna: StaffMember = { id: 'st-1', name: 'Anna Bianchi', role: 'Istruttrice' };
const paid: CashTransaction = {
  id: 'tx-1',
  date: '2027-03-01',
  category: 'Staff',
  method: 'Bonifico',
  income: null,
  expense: 1000,
  description: 'Anna Bianchi - Quota lavoro sportivo dilettantistico (Corso di marzo)',
  staffId: 'st-1',
  staffPaymentKind: 'compenso_sportivo',
  relatedMemberName: 'Anna Bianchi',
} as CashTransaction;
const profile = { name: 'ASD', activeYear: 2027 } as AssociationProfile;
const props = (over: Partial<StaffPaymentPanelProps> = {}): StaffPaymentPanelProps => ({
  request: { seq: 1, request: { mode: 'new' } },
  staff: [anna],
  transactions: [paid],
  events: [],
  profile,
  onCreate: () => undefined,
  onUpdate: () => true,
  onNewStaffMember: noop,
  onClose: noop,
  now: new Date('2027-03-10T10:00:00'),
  ...over,
});

describe('StaffPaymentPanel', () => {
  it('nuovo: titolo «Registra compenso» e soglia con i pagamenti già fatti', () => {
    const s = text(renderToStaticMarkup(<StaffPaymentPanel {...props()} />));
    assert.match(s, /Registra compenso/);
    assert.match(s, /Dopo questo pagamento: 1\.?000,00 € su 5\.?000,00 €/);
  });

  it('modifica: dati del movimento, dettagli ripresi, soglia senza il compenso stesso', () => {
    const html = renderToStaticMarkup(
      <StaffPaymentPanel {...props({ request: { seq: 2, request: { mode: 'edit', txId: 'tx-1' } } })} />,
    );
    const s = text(html);
    assert.match(s, /Modifica compenso/);
    assert.match(html, /value="Corso di marzo"/);
    assert.match(html, /value="2027-03-01"/);
    assert.match(s, /Dopo questo pagamento: 1\.?000,00 € su 5\.?000,00 €/);
  });

  it('modifica di un movimento che non c’è più: niente scheda', () => {
    const html = renderToStaticMarkup(
      <StaffPaymentPanel {...props({ request: { seq: 3, request: { mode: 'edit', txId: 'gone' } } })} />,
    );
    assert.doesNotMatch(html, /id="btn-staff-pay-save"/);
  });

  it('nessun collaboratore: una riga e «Nuovo collaboratore»', () => {
    const s = text(renderToStaticMarkup(<StaffPaymentPanel {...props({ staff: [] })} />));
    assert.match(s, /Prima aggiungi un collaboratore\./);
    assert.match(s, /Nuovo collaboratore/);
  });
});

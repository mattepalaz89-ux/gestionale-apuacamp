import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types';
import { cardMailtoHref, cardShareText, cardWhatsappHref, clickPercent, sampleCardMember } from './digitalCardPanel';

const member = {
  id: 'm1',
  childName: 'Lia Verdi',
  parentName: 'Paola Verdi',
  parentEmail: 'paola@example.it',
  parentPhone: '333 123 4567',
} as unknown as Member;
const asd = { name: 'ASD Prova', affiliation: 'Ente', activeYear: 2027 };
const card = { cardNumber: 'T-42', insurance: 'Gold', expiry: '2027-12-31' };

describe('cardShareText', () => {
  it('testo del messaggio con numero, copertura e scadenza in formato 31/12/2027', () => {
    const text = cardShareText(member, asd, card);
    assert.match(text, /^Gentile Paola Verdi,/);
    assert.match(text, /• Numero Tessera: T-42/);
    assert.match(text, /• Copertura Assicurativa: Gold/);
    assert.match(text, /• Validità \/ Scadenza: 31\/12\/2027/);
    assert.match(text, /ASD Prova$/);
  });
});

describe('cardMailtoHref e cardWhatsappHref', () => {
  it('email al genitore con oggetto e testo', () => {
    const href = cardMailtoHref(member, asd, card);
    assert.ok(
      href.startsWith('mailto:paola%40example.it?subject=Tessera%20Associativa%20Digitale%202027%20-%20Lia%20Verdi'),
    );
    assert.ok(href.includes('&body=Gentile%20Paola%20Verdi'));
  });
  it('WhatsApp con il prefisso 39 aggiunto solo se manca', () => {
    assert.ok(cardWhatsappHref(member, asd, card).startsWith('https://wa.me/393331234567?text='));
    const withPrefix = { ...member, parentPhone: '+39 333 1234567' } as Member;
    assert.ok(cardWhatsappHref(withPrefix, asd, card).startsWith('https://wa.me/393331234567?text='));
    const noPhone = { ...member, parentPhone: '' } as Member;
    assert.ok(cardWhatsappHref(noPhone, asd, card).startsWith('https://wa.me/?text='));
  });
});

describe('clickPercent', () => {
  it('posizione del clic in percentuale, dentro i margini della tessera', () => {
    const rect = { left: 100, top: 50, width: 400, height: 250 };
    assert.deepEqual(clickPercent(rect, 300, 175), { x: 50, y: 50 });
    assert.deepEqual(clickPercent(rect, 90, 40), { x: 2, y: 4 });
    assert.deepEqual(clickPercent(rect, 600, 400), { x: 96, y: 94 });
  });
});

describe('sampleCardMember', () => {
  it("socio d'esempio con tessera dell'anno attivo", () => {
    const s = sampleCardMember(2027);
    assert.equal(s.id, 'sample-member');
    assert.equal(s.membershipCardNumber, 'USACLI-2027-042');
    assert.equal(s.expiryDate, '31/12/2027');
  });
});

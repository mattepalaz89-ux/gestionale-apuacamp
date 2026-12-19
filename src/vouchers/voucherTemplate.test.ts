import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, GiftVoucher } from '../types';
import {
  DEFAULT_VOUCHER_TEMPLATE,
  VOUCHER_FIELD_IDS,
  resolveVoucherTemplate,
  sampleVoucher,
  updateVoucherField,
  voucherFieldText,
} from './voucherTemplate';

const profile = { name: 'ASD Prova', activeYear: 2027 } as AssociationProfile;
const voucher = {
  id: 'gv1',
  code: 'BR-2027-004',
  amount: 75.5,
  expiryDate: '2027-12-31',
  beneficiaryName: 'Anna Rossi',
  uses: [],
} as unknown as GiftVoucher;

describe('modello dell’immagine del buono', () => {
  it('senza modello salvato usa quello predefinito, con tutti i campi', () => {
    const tpl = resolveVoucherTemplate(profile);
    assert.deepEqual(tpl, DEFAULT_VOUCHER_TEMPLATE);
    assert.deepEqual(
      tpl.fields.map((f) => f.id),
      [...VOUCHER_FIELD_IDS],
    );
  });

  it('un modello salvato a metà si completa con i predefiniti', () => {
    const tpl = resolveVoucherTemplate({
      ...profile,
      giftVoucherTemplate: {
        ...DEFAULT_VOUCHER_TEMPLATE,
        titleText: 'Regalo!',
        fields: [{ ...DEFAULT_VOUCHER_TEMPLATE.fields[1], xPercent: 10 }],
      },
    });
    assert.equal(tpl.titleText, 'Regalo!');
    assert.equal(tpl.fields.length, VOUCHER_FIELD_IDS.length);
    assert.equal(tpl.fields.find((f) => f.id === DEFAULT_VOUCHER_TEMPLATE.fields[1].id)?.xPercent, 10);
  });

  it('cambia un solo campo', () => {
    const next = updateVoucherField(DEFAULT_VOUCHER_TEMPLATE, 'value', { fontSize: 40, visible: false });
    const value = next.fields.find((f) => f.id === 'value')!;
    assert.equal(value.fontSize, 40);
    assert.equal(value.visible, false);
    assert.deepEqual(
      next.fields.filter((f) => f.id !== 'value'),
      DEFAULT_VOUCHER_TEMPLATE.fields.filter((f) => f.id !== 'value'),
    );
  });

  it('testi: nome, numero, valore, scadenza, associazione, titolo e messaggio', () => {
    const tpl = { ...DEFAULT_VOUCHER_TEMPLATE, titleText: 'Buono regalo', messageText: 'Auguri!' };
    assert.equal(voucherFieldText('beneficiary', voucher, profile, tpl), 'Anna Rossi');
    assert.equal(voucherFieldText('code', voucher, profile, tpl), 'N° BR-2027-004');
    assert.match(voucherFieldText('value', voucher, profile, tpl), /^75,50\s€$/);
    assert.equal(voucherFieldText('expiry', voucher, profile, tpl), 'Valido fino al 31/12/2027');
    assert.equal(voucherFieldText('expiry', { ...voucher, expiryDate: undefined }, profile, tpl), '');
    assert.equal(voucherFieldText('associationName', voucher, profile, tpl), 'ASD Prova');
    assert.equal(voucherFieldText('title', voucher, profile, tpl), 'Buono regalo');
    assert.equal(voucherFieldText('message', voucher, profile, tpl), 'Auguri!');
  });

  it('buono d’esempio per l’anteprima', () => {
    const s = sampleVoucher(profile);
    assert.equal(s.code, 'BR-2027-001');
    assert.ok(s.beneficiaryName.length > 0);
    assert.ok(s.amount > 0);
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, Member } from '../types';
import { createDefaultAppState } from '../utils/storage';
import {
  DEFAULT_INSURANCE_TYPE_LABELS,
  resolveDigitalCardConfig,
  resolveInsuranceTypeLabels,
} from '../utils/digitalCard';
import {
  applyLogoSnapshot,
  cardOverridesFor,
  expiryToStore,
  logoSnapshot,
  memberCardChanged,
  patchCardConfig,
  pickCardConfig,
  resetInsuranceLabels,
  setInsuranceLabel,
  updateCardField,
} from './digitalCardDesign';

const base = (): AssociationProfile => createDefaultAppState(2027).profile;

describe('patchCardConfig e pickCardConfig', () => {
  it('cambia solo le voci indicate, partendo dal modello completo', () => {
    const p = patchCardConfig(base(), { themePreset: 'gold_prestige' });
    const cfg = resolveDigitalCardConfig(p);
    assert.equal(cfg.themePreset, 'gold_prestige');
    assert.equal(cfg.fields.length, resolveDigitalCardConfig(base()).fields.length);
  });
  it('rimettere le voci prese prima annulla la modifica senza toccare le altre', () => {
    const before = pickCardConfig(base(), ['backgroundDataUrl', 'backgroundFileName']);
    let p = patchCardConfig(base(), { backgroundDataUrl: 'data:x', backgroundFileName: 'sfondo.pdf' });
    p = patchCardConfig(p, { themePreset: 'minimal_light' }); // cambiato da un altro dispositivo
    p = patchCardConfig(p, before);
    const cfg = resolveDigitalCardConfig(p);
    assert.equal(cfg.backgroundDataUrl, undefined);
    assert.equal(cfg.backgroundFileName, undefined);
    assert.equal(cfg.themePreset, 'minimal_light');
  });
});

describe('updateCardField', () => {
  it('sposta un solo campo e lascia gli altri come sono sul profilo più recente', () => {
    const other = resolveDigitalCardConfig(base()).fields[1];
    let p = updateCardField(base(), other.id, { color: '#000000' });
    p = updateCardField(p, 'memberName', { xPercent: 40, yPercent: 60 });
    const cfg = resolveDigitalCardConfig(p);
    const name = cfg.fields.find((f) => f.id === 'memberName');
    assert.equal(name?.xPercent, 40);
    assert.equal(name?.yPercent, 60);
    assert.equal(cfg.fields.find((f) => f.id === other.id)?.color, '#000000');
  });
});

describe('nomi delle assicurazioni', () => {
  it('cambia un nome tenendo gli altri', () => {
    const p = setInsuranceLabel(base(), 'Gold', 'Oro');
    assert.equal(p.insuranceTypeLabels?.Gold, 'Oro');
    assert.equal(p.insuranceTypeLabels?.Base, resolveInsuranceTypeLabels(base()).Base);
  });
  it('ripristino ai nomi predefiniti', () => {
    const p = resetInsuranceLabels(setInsuranceLabel(base(), 'Gold', 'Oro'));
    assert.deepEqual(p.insuranceTypeLabels, DEFAULT_INSURANCE_TYPE_LABELS);
  });
});

describe('stemma', () => {
  it('la fotografia dello stemma rimette logo e «Mostra stemma» com’erano', () => {
    const start = patchCardConfig(base(), { showLogo: false });
    const snap = logoSnapshot(start);
    let p: AssociationProfile = { ...patchCardConfig(start, { showLogo: true }), logoImageDataUrl: 'data:nuovo' };
    p = applyLogoSnapshot(p, snap);
    assert.equal(p.logoImageDataUrl, start.logoImageDataUrl);
    assert.equal(resolveDigitalCardConfig(p).showLogo, false);
  });
});

describe('dati della tessera del socio', () => {
  // Dopo la lettura da Drive le date dei soci sono in formato ISO (migrations.ts).
  const m = { id: 'm1', membershipCardNumber: 'T-7', expiryDate: '2027-08-31' } as Member;
  it('parte dal numero e dalla scadenza del socio, scritta come 31/08/2027', () => {
    assert.deepEqual(cardOverridesFor(m, 2027), { cardNumber: 'T-7', insurance: '', expiry: '31/08/2027' });
  });
  it('senza scadenza propone il 31/12 dell’anno', () => {
    assert.equal(cardOverridesFor({ id: 'm2' } as Member, 2027).expiry, '31/12/2027');
  });
  it('dice se numero o scadenza sono diversi da quelli salvati', () => {
    assert.equal(memberCardChanged(m, { cardNumber: 'T-7', insurance: 'x', expiry: '31/08/2027' }, 2027), false);
    assert.equal(memberCardChanged(m, { cardNumber: 'T-8', insurance: '', expiry: '31/08/2027' }, 2027), true);
    assert.equal(memberCardChanged(m, { cardNumber: 'T-7', insurance: '', expiry: '31/12/2027' }, 2027), true);
    assert.equal(
      memberCardChanged({ id: 'm2' } as Member, cardOverridesFor({ id: 'm2' } as Member, 2027), 2027),
      false,
    );
  });
  it('la scadenza si salva in ISO come le altre date; un testo non riconosciuto resta com’è', () => {
    assert.equal(expiryToStore(' 31/08/2099 '), '2099-08-31');
    assert.equal(expiryToStore('fine stagione'), 'fine stagione');
  });
});

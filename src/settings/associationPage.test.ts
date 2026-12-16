import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile } from '../types';
import {
  applyAssociationChanges,
  associationChanges,
  associationFormFor,
  rebaseAssociationForm,
  validateAssociationForm,
} from './associationPage';

// Pacchetto D-4 — Impostazioni › Dati associazione (redesign 2b-13a, IMP-17).

const profile = (over: Partial<AssociationProfile> = {}): AssociationProfile =>
  ({
    name: 'ASD Prova',
    legalType: 'Associazione Sportiva Dilettantistica',
    fiscalCode: '90000000000',
    address: 'Via Roma 1',
    president: 'Mario Rossi',
    iban: 'IT60X0542811101000000123456',
    affiliation: 'US ACLI',
    email: 'info@example.org',
    phone: '0585 000000',
    activeYear: 2027,
    hasAdultMembers: false,
    showApuacampAttributionInDocs: true,
    ...over,
  }) as AssociationProfile;

describe('associationFormFor', () => {
  it('prende i campi del profilo; i campi mancanti diventano vuoti', () => {
    const f = associationFormFor(profile({ phone: undefined as unknown as string }));
    assert.equal(f.name, 'ASD Prova');
    assert.equal(f.phone, '');
    assert.equal(f.hasAdultMembers, false);
    assert.equal(f.showApuacampAttributionInDocs, true);
  });
});

describe('validateAssociationForm', () => {
  it('nome e codice fiscale obbligatori; email solo se scritta bene', () => {
    const f = associationFormFor(profile());
    assert.deepEqual(validateAssociationForm(f), {});
    const bad = validateAssociationForm({ ...f, name: '  ', fiscalCode: '', email: 'info' });
    assert.deepEqual(Object.keys(bad).sort(), ['email', 'fiscalCode', 'name']);
    assert.deepEqual(validateAssociationForm({ ...f, email: '' }), {});
  });
});

describe('associationChanges', () => {
  it('solo i campi cambiati, con spazi tolti e IBAN maiuscolo senza spazi', () => {
    const base = associationFormFor(profile());
    const form = { ...base, president: ' Anna Bianchi ', iban: 'it60 x054 2811 1010 0000 0123 457' };
    assert.deepEqual(associationChanges(base, form), {
      president: 'Anna Bianchi',
      iban: 'IT60X0542811101000000123457',
    });
  });

  it('nessuna modifica: oggetto vuoto', () => {
    const base = associationFormFor(profile());
    assert.deepEqual(associationChanges(base, { ...base, name: 'ASD Prova ' }), {});
  });

  it('le caselle contano come modifiche', () => {
    const base = associationFormFor(profile());
    assert.deepEqual(associationChanges(base, { ...base, hasAdultMembers: true }), { hasAdultMembers: true });
  });
});

describe('applyAssociationChanges', () => {
  it('non tocca ciò che un altro dispositivo ha cambiato nel frattempo', () => {
    const base = associationFormFor(profile());
    const changes = associationChanges(base, { ...base, phone: '333 1234567' });
    // Nel frattempo l'altro dispositivo ha cambiato il nome e l'anno.
    const latest = profile({ name: 'ASD Nuovo Nome', activeYear: 2028 });
    const saved = applyAssociationChanges(latest, changes);
    assert.equal(saved.name, 'ASD Nuovo Nome');
    assert.equal(saved.activeYear, 2028);
    assert.equal(saved.phone, '333 1234567');
  });
});

describe('rebaseAssociationForm', () => {
  it('i campi non toccati prendono il valore arrivato da un altro dispositivo, quelli toccati restano', () => {
    const base = associationFormFor(profile());
    const form = { ...base, phone: '333 1234567' };
    const next = associationFormFor(profile({ name: 'ASD Nuovo Nome' }));
    const rebased = rebaseAssociationForm(base, form, next);
    assert.equal(rebased.name, 'ASD Nuovo Nome');
    assert.equal(rebased.phone, '333 1234567');
    // Salvando ora si manda solo il telefono: il nome nuovo non viene riscritto.
    assert.deepEqual(associationChanges(next, rebased), { phone: '333 1234567' });
  });
});

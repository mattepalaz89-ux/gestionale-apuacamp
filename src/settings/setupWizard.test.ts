import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile } from '../types';
import { DEFAULT_CARD_TYPES } from '../utils/migrations';
import { pickProfile, selectDeadlinePreset, setAdultMembers, wizardDraftFrom, wizardPatch } from './setupWizard';

const base = (): AssociationProfile =>
  ({
    name: 'ASD Verde',
    associationId: 'asd-123',
    activeYear: 2027,
    fiscalCode: '123',
    iban: '',
    cardTypes: [{ id: 'Base', label: 'Tessera base', defaultPrice: 10 }],
    ageGroups: [{ id: '6-11', label: '6-11 anni' }],
    cashCategories: [{ id: 'Quote', label: 'Quote', kind: 'entrata' }],
    eventCategories: [{ id: 'campo', label: 'Campo', cashCategoryId: 'Quote' }],
  }) as unknown as AssociationProfile;

describe('wizardDraftFrom', () => {
  it('le liste vuote diventano quelle predefinite', () => {
    const draft = wizardDraftFrom({ ...base(), cardTypes: [] });
    assert.deepEqual(draft.cardTypes, DEFAULT_CARD_TYPES);
    assert.notEqual(draft.cardTypes, DEFAULT_CARD_TYPES);
  });
});

describe('wizardPatch', () => {
  it('solo il nome cambiato: patch con nome, configurazione completata e id', () => {
    const original = base();
    const draft = { ...wizardDraftFrom(original), name: 'ASD Blu' };
    assert.deepEqual(wizardPatch(original, draft), {
      name: 'ASD Blu',
      onboardingCompleted: true,
      associationId: 'asd-123',
    });
  });
  it('profilo senza tessere: salva le tessere predefinite', () => {
    const original = { ...base(), cardTypes: [] };
    const patch = wizardPatch(original, wizardDraftFrom(original));
    assert.deepEqual(patch.cardTypes, DEFAULT_CARD_TYPES);
  });
  it('nome vuoto: «Associazione Sportiva Dilettantistica»', () => {
    const original = base();
    assert.equal(
      wizardPatch(original, { ...wizardDraftFrom(original), name: '  ' }).name,
      'Associazione Sportiva Dilettantistica',
    );
  });
  it('applicata a un profilo cambiato altrove non tocca gli altri campi', () => {
    const original = base();
    const patch = wizardPatch(original, { ...wizardDraftFrom(original), president: 'Anna Rossi' });
    const latest = { ...original, iban: 'IT00X' };
    const saved = { ...latest, ...patch };
    assert.equal(saved.iban, 'IT00X');
    assert.equal(saved.president, 'Anna Rossi');
  });
});

describe('aiuti della configurazione', () => {
  it('soci adulti: aggiunge il gruppo «Adulti» una volta sola', () => {
    const once = setAdultMembers(wizardDraftFrom(base()), true);
    const twice = setAdultMembers(once, true);
    assert.equal(twice.hasAdultMembers, true);
    assert.equal(twice.ageGroups?.filter((g) => g.id.toLowerCase() === 'adulti').length, 1);
  });
  it('modello di scadenze: imposta il modello e copia le scadenze', () => {
    const draft = selectDeadlinePreset(wizardDraftFrom(base()), 'asd_generica');
    assert.equal(draft.deadlinePreset, 'asd_generica');
    assert.ok((draft.deadlineTemplates?.length ?? 0) > 0);
  });
  it('pickProfile prende solo le chiavi chieste', () => {
    assert.deepEqual(pickProfile(base(), ['name', 'iban']), { name: 'ASD Verde', iban: '' });
  });
});

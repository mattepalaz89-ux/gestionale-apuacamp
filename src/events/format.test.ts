import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eventCategoryLabel, formatEventDate } from './format';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';

// Redesign tappa 2b-1 — Date ed etichette della testata di Eventi.

const noCategories = { ...INITIAL_ASSOCIATION_PROFILE, eventCategories: undefined };

describe('formatEventDate', () => {
  it('una data AAAA-MM-GG si scrive per esteso', () => {
    assert.equal(formatEventDate('2027-05-15'), '15 maggio 2027');
  });

  it('un testo che non è una data resta com\'è', () => {
    assert.equal(formatEventDate('fine giugno'), 'fine giugno');
  });
});

describe('eventCategoryLabel', () => {
  it('senza categorie personalizzate: l\'id con gli spazi', () => {
    assert.equal(eventCategoryLabel('summer_camp', noCategories), 'summer camp');
  });

  it('con una categoria dell\'associazione: la sua etichetta', () => {
    const profile = {
      ...INITIAL_ASSOCIATION_PROFILE,
      eventCategories: [{ id: 'gita', label: 'Gita in montagna', cashCategoryId: 'Evento' }],
    };
    assert.equal(eventCategoryLabel('gita', profile), 'Gita in montagna');
  });
});

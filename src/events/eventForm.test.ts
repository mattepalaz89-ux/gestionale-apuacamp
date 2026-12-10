import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eventCategoryOptions, eventFormFrom, eventFromForm, newEventForm, validateEvent } from './eventForm';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { EventItem } from '../types';

// Redesign tappa 2b-1e — modulo "Nuovo evento" / "Modifica evento".

const profile = { ...INITIAL_ASSOCIATION_PROFILE, affiliation: 'Affiliata CSEN', activeYear: 2027 };

const full: EventItem = {
  id: 'ev-1', name: 'Campo di Pasqua', category: 'summer_camp', date: '2027-04-10', location: 'Rifugio Nello',
  ageGroups: '6-11 anni', conditions: 'Tessera valida', depositDefault: 50, memberPrice: 130, nonMemberPrice: 150.5,
  defaultDiscountType: 'percent', defaultDiscountValue: 10, defaultDiscountLabel: 'Fratelli', notes: 'Portare il sacco a pelo',
  status: 'in_corso', targetStaffCount: 4,
};

describe('newEventForm', () => {
  it('propone solo valori dell\'associazione: condizioni con l\'ente, quote a 0, stato aperto, staff 3', () => {
    const v = newEventForm(profile);
    assert.match(v.conditions, /CSEN/);
    assert.equal(v.name, '');
    assert.equal(v.memberPrice, '0');
    assert.equal(v.nonMemberPrice, '0');
    assert.equal(v.depositDefault, '0');
    assert.equal(v.status, 'aperto');
    assert.equal(v.date, '2027-05-15');
    assert.equal(v.staffCount, '3');
    assert.equal(v.discountType, 'none');
  });
});

describe('newEventForm: tipo proposto', () => {
  it('è la prima categoria dell\'associazione, non "rifugio" fisso', () => {
    const custom = { ...profile, eventCategories: [{ id: 'gita', label: 'Gita in montagna', cashCategoryId: 'Evento' }] };
    assert.equal(newEventForm(custom).category, 'gita');
    assert.deepEqual(eventCategoryOptions(custom, newEventForm(custom).category).map((o) => o.value), ['gita']);
  });
  it('senza categorie nelle Impostazioni resta "rifugio" (la prima delle predefinite)', () => {
    assert.equal(newEventForm({ ...profile, eventCategories: [] }).category, 'rifugio');
  });
});

describe('eventFormFrom / eventFromForm', () => {
  it('un evento completo torna uguale, con le virgole nei decimali', () => {
    const v = eventFormFrom(full);
    assert.equal(v.nonMemberPrice, '150,5');
    const { id: _id, ...rest } = full;
    assert.deepEqual(eventFromForm(v), rest);
  });

  it('"45,50" diventa 45.5; spazi tolti; un campo vuoto vale 0', () => {
    const v = { ...eventFormFrom(full), memberPrice: '45,50', name: '  Uscita  ', depositDefault: '' };
    const ev = eventFromForm(v);
    assert.equal(ev.memberPrice, 45.5);
    assert.equal(ev.name, 'Uscita');
    assert.equal(ev.depositDefault, 0);
  });

  it('senza fasce d\'età l\'evento resta senza: nessun valore inventato', () => {
    assert.equal(eventFormFrom({ ...full, ageGroups: undefined }).ageGroups, '');
  });

  it('senza caparra salvata propone metà della quota soci, come oggi', () => {
    assert.equal(eventFormFrom({ ...full, depositDefault: undefined }).depositDefault, '65');
  });
});

describe('validateEvent', () => {
  const ok = () => eventFormFrom(full);
  it('un modulo completo non ha errori', () => {
    assert.deepEqual(validateEvent(ok()), {});
  });
  it('nome di soli spazi', () => {
    assert.equal(validateEvent({ ...ok(), name: '   ' }).name, 'events.eventForm.errors.name');
  });
  it('quote non valide o negative', () => {
    assert.equal(validateEvent({ ...ok(), memberPrice: 'abc' }).memberPrice, 'events.eventForm.errors.amount');
    assert.equal(validateEvent({ ...ok(), nonMemberPrice: '-5' }).nonMemberPrice, 'events.eventForm.errors.amount');
    assert.equal(validateEvent({ ...ok(), depositDefault: 'x' }).depositDefault, 'events.eventForm.errors.amount');
  });
  it('staff previsto almeno 1, intero', () => {
    assert.equal(validateEvent({ ...ok(), staffCount: '0' }).staffCount, 'events.eventForm.errors.staff');
    assert.equal(validateEvent({ ...ok(), staffCount: '2,5' }).staffCount, 'events.eventForm.errors.staff');
  });
  it('sconto: percentuale oltre 100; valore ignorato senza sconto', () => {
    assert.equal(validateEvent({ ...ok(), discountValue: '120' }).discountValue, 'events.eventForm.errors.percent');
    assert.deepEqual(validateEvent({ ...ok(), discountType: 'none', discountValue: 'abc' }), {});
  });
});

describe('eventCategoryOptions', () => {
  const custom = {
    ...profile,
    eventCategories: [
      { id: 'gita', label: 'Gita in montagna', cashCategoryId: 'Evento' },
      { id: 'rifugio', label: 'Rifugio / Weekend', cashCategoryId: 'Evento' },
    ],
  };
  it('le categorie dell\'associazione, nell\'ordine', () => {
    assert.deepEqual(eventCategoryOptions(custom), [
      { value: 'gita', label: 'Gita in montagna' },
      { value: 'rifugio', label: 'Rifugio / Weekend' },
    ]);
  });
  it('più quella dell\'evento se non è più in elenco', () => {
    assert.deepEqual(eventCategoryOptions(custom, 'vecchia_cat').at(-1), { value: 'vecchia_cat', label: 'vecchia cat' });
    assert.equal(eventCategoryOptions(custom, 'gita').length, 2);
  });
});

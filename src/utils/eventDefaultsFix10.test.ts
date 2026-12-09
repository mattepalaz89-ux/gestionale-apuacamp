import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { newEventFormDefaults } from './eventDefaults';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { AssociationProfile } from '../types';

// FIX 10 — Un evento nuovo NON propone dati di un'altra associazione
// (luogo "Alpi Apuane", prezzi 130/140 €, caparra 70 €, "Tessera US ACLI").

const profile = (patch: Partial<AssociationProfile>): AssociationProfile => ({
  ...INITIAL_ASSOCIATION_PROFILE,
  ...patch,
});

describe('FIX 10 - valori proposti per un evento nuovo', () => {
  it('condizioni con l\'ente dell\'associazione (CSEN), mai US ACLI', () => {
    const d = newEventFormDefaults(profile({ affiliation: 'Affiliata CSEN' }));
    assert.equal(d.conditions, 'Tessera CSEN in corso di validità, caparra alla prenotazione.');
  });

  it('condizioni senza ente se l\'associazione non è affiliata', () => {
    const d = newEventFormDefaults(profile({ affiliation: 'Non affiliata' }));
    assert.equal(d.conditions, 'Tessera associativa in corso di validità, caparra alla prenotazione.');
  });

  it('luogo vuoto, prezzi e caparra a 0: si inseriscono a mano', () => {
    const d = newEventFormDefaults(profile({ affiliation: 'Affiliata UISP' }));
    assert.equal(d.location, '');
    assert.equal(d.memberPrice, 0);
    assert.equal(d.nonMemberPrice, 0);
    assert.equal(d.depositDefault, 0);
  });

  it('fasce d\'età prese da quelle configurate dall\'associazione', () => {
    const d = newEventFormDefaults(
      profile({
        ageGroups: [
          { id: 'g1', label: '8-12 anni' },
          { id: 'g2', label: 'Adulti' },
        ],
      })
    );
    assert.equal(d.ageGroups, '8-12 anni, Adulti');
  });

  it('nessuna fascia d\'età configurata: campo vuoto', () => {
    const d = newEventFormDefaults(profile({ ageGroups: [] }));
    assert.equal(d.ageGroups, '');
  });
});

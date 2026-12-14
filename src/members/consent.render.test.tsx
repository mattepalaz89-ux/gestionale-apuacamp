import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { Member } from '../types';
import { ToastProvider } from '../ui/Toast';
import { ConsentPanel } from './ConsentPanel';
import { ConsentEmailForm } from './ConsentEmailForm';

// Redesign tappa 2b-6b — "Modulo da firmare" (SOC-19) nel pannello laterale.

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const profile = { ...INITIAL_ASSOCIATION_PROFILE, name: 'ASD Prova', activeYear: 2027 };

const anna: Member = {
  id: 'm1',
  childName: 'Anna Rossi',
  birthDate: '14/06/2016',
  birthPlace: 'Massa',
  group: '6-11',
  childFiscalCode: '',
  childAddress: '',
  parentName: 'Paola Rossi',
  parentFiscalCode: '',
  parentPhone: '333 1234567',
  parentEmail: 'paola@example.com',
  membershipCardNumber: 'T-1',
  isPaid: true,
  expiryDate: '31/12/2027',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
};

const panel = (m: Member | null, withTemplate = true) =>
  renderToStaticMarkup(
    <ToastProvider>
      <ConsentPanel
        member={m}
        profile={profile}
        docDate="14/12/2026"
        onClose={noop}
        onUpdateMember={noop}
        onUpdateProfile={withTemplate ? noop : undefined}
      />
    </ToastProvider>,
  );

describe('Pannello "Modulo da firmare"', () => {
  it('titolo con il nome, stato del modulo, azioni e anteprima in preparazione', () => {
    const html = panel(anna);
    const body = text(html);
    assert.match(body, /Modulo da firmare di Anna Rossi/);
    assert.match(body, /Stato del modulo Email per la firma inviata Modulo firmato e archiviato/);
    assert.match(body, /Invia con Gmail Scarica PDF Stampa/);
    assert.match(body, /Anteprima del modulo/);
    // L'immagine si disegna nel browser: prima si vede il segnaposto e "Stampa" non è ancora attivo.
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Stampa/);
  });

  it('caselle con lo stato salvato e data di invio', () => {
    const html = panel({ ...anna, signedFormEmailSent: true, signedFormSentAt: '01/12/2026', formSignedAndArchived: true });
    assert.equal((html.match(/<input[^>]*type="checkbox"[^>]*checked=""/g) || []).length, 2);
    assert.match(text(html), /Email per la firma inviata Inviata il 01\/12\/2026/);
  });

  it('nessuna data se l\'email non è segnata come inviata', () => {
    const html = panel({ ...anna, signedFormEmailSent: false, signedFormSentAt: '01/12/2026' });
    assert.doesNotMatch(text(html), /Inviata il/);
    assert.equal((html.match(/<input[^>]*type="checkbox"[^>]*checked=""/g) || []).length, 0);
  });

  it('nessun socio: pannello chiuso e vuoto', () => {
    const html = panel(null);
    assert.doesNotMatch(text(html), /Stato del modulo/);
  });
});

describe('"Invia con Gmail"', () => {
  const form = (withTemplate = true) =>
    renderToStaticMarkup(
      <ConsentEmailForm
        member={anna}
        profile={profile}
        docDate="14/12/2026"
        attachmentName="Riepilogo_Dati_e_Consensi_Anna_Rossi_2027.pdf"
        onSend={async () => {}}
        onCancel={noop}
        onSaveTemplate={withTemplate ? noop : undefined}
      />,
    );

  it('email del genitore, oggetto e messaggio già compilati, allegato', () => {
    const html = form();
    assert.match(html, /type="email"[^>]*value="paola@example.com"/);
    assert.match(html, /value="ASD Prova - Modulo Riepilogo Dati e Consensi da Firmare per Anna Rossi"/);
    assert.match(html, /Gentile Paola Rossi,/);
    const body = text(html);
    assert.match(body, /Email del genitore \(obbligatorio\)/);
    assert.match(body, /Allegato: Riepilogo_Dati_e_Consensi_Anna_Rossi_2027\.pdf/);
    assert.match(body, /Invia email Annulla Modifica il modello per tutti i soci/);
  });

  it('ogni campo ha un\'etichetta collegata', () => {
    const html = form();
    const ids = [...html.matchAll(/<(?:input|textarea)[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(ids.length, 3);
    for (const id of ids) assert.match(html, new RegExp(`<label[^>]*for="${id}"`));
  });

  it('senza permesso di salvare il modello non c\'è "Modifica il modello"', () => {
    assert.doesNotMatch(text(form(false)), /Modifica il modello/);
  });
});

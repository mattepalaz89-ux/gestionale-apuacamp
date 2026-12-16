import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AssociationProfile } from '../types';
import { ToastProvider } from '../ui/Toast';
import { AssociationSection } from './AssociationSection';
import { ResetSection } from './ResetSection';

// Pacchetto D-4 — Impostazioni › Dati associazione e Azzera gestionale (redesign 2b-13a).

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};

const profile = {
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
  hasAdultMembers: true,
  showApuacampAttributionInDocs: false,
} as AssociationProfile;

const association = () =>
  renderToStaticMarkup(
    <ToastProvider>
      <AssociationSection
        profile={profile}
        onChangeProfile={noop}
        onOpenWizard={noop}
        onOpenYearPicker={noop}
        onOpenDigitalCard={noop}
        onOpenReceipts={noop}
        onOpenGoogleForms={noop}
      />
    </ToastProvider>,
  );

describe('AssociationSection', () => {
  it('il modulo mostra i dati attuali, nome e codice fiscale obbligatori', () => {
    const html = association();
    assert.match(html, /id="input-association-name"[^>]*value="ASD Prova"/);
    assert.match(html, /id="input-association-fiscal-code"[^>]*value="90000000000"/);
    assert.match(html, /id="input-association-iban"[^>]*value="IT60X0542811101000000123456"/);
    assert.match(html, /id="check-association-adults"[^>]*checked=""/);
    assert.doesNotMatch(html, /id="check-association-attribution"[^>]*checked=""/);
    assert.match(text(html), /Nome dell'associazione \(obbligatorio\)/);
    assert.match(text(html), /Codice fiscale \(obbligatorio\)/);
  });

  it("l'anno non si scrive nel modulo: si mostra e si cambia con «Cambia l'anno»", () => {
    const html = association();
    assert.match(text(html), /Stai lavorando sul 2027\. Cambia l'anno/);
    assert.doesNotMatch(html, /type="number"/);
  });

  it('configurazione guidata e collegamenti alle altre impostazioni; timbro e firma non si caricano più qui', () => {
    const tx = text(association());
    assert.match(tx, /Configurazione guidata/);
    assert.match(tx, /Tessera digitale e nomi delle assicurazioni/);
    assert.match(tx, /Timbro, firma e testi delle ricevute/);
    assert.match(tx, /Domande dei Moduli Google/);
    assert.doesNotMatch(association(), /type="file"/);
  });
});

describe('ResetSection', () => {
  it("dice la verità: si cancella tutto, anche i dati dell'associazione, dopo una copia", () => {
    const tx = text(renderToStaticMarkup(<ResetSection onReset={noop} />));
    assert.match(tx, /soci e tessere, eventi e iscrizioni, cassa, ricevute, gadget/);
    assert.match(tx, /Anche il nome e i dati dell'associazione tornano quelli iniziali/);
    assert.match(tx, /si salva da sola una copia di tutto/);
    assert.match(tx, /Drive e backup/);
    assert.doesNotMatch(tx, /cassa e soci azzerati/);
  });

  it('il pulsante apre la conferma; finché non si conferma non succede niente', () => {
    const html = renderToStaticMarkup(<ResetSection onReset={() => assert.fail('non deve azzerare')} />);
    assert.match(html, /id="btn-reset-open"/);
    assert.doesNotMatch(html, /<dialog[^>]*open/);
  });
});

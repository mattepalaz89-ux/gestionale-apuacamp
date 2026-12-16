import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultAppState } from '../utils/storage';
import type { AssociationProfile, ReceiptDynamicField } from '../types';
import {
  addDiscountLabel,
  applyReceiptSettingsChanges,
  buildDynamicField,
  defaultEmailTemplates,
  defaultReceiptConfig,
  hasReceiptSettingsChanges,
  insertToken,
  parseOptions,
  previewBadgeTitle,
  rebaseReceiptSettingsForm,
  receiptSettingsChanges,
  receiptSettingsFormFor,
  removeDiscountLabel,
  resolvePreviewFields,
  samplePlaceholderContext,
  validateCustomLine,
  receiptTabForIntent,
  validateNewDynamicField,
} from './receiptSettingsPage';

const profile = (): AssociationProfile => createDefaultAppState(2027).profile;

test('modulo: parte dalla configurazione completa (campi, timbro e firma) e dai cinque modelli email', () => {
  const f = receiptSettingsFormFor(profile());
  assert.ok((f.config.dynamicFields ?? []).length > 0);
  assert.ok(f.config.stampOverlay && f.config.signatureOverlay);
  assert.equal(Object.keys(f.emails).length, 5);
});

test('modifiche: solo le voci davvero cambiate (testi, campi, email)', () => {
  const base = receiptSettingsFormFor(profile());
  const form = {
    config: { ...base.config, footerNotes: 'Grazie!' },
    emails: {
      ...base.emails,
      ricevuta_tessera: { ...base.emails.ricevuta_tessera, subjectTemplate: 'Tessera {{anno}}' },
    },
  };
  const c = receiptSettingsChanges(base, form);
  assert.deepEqual(Object.keys(c.config), ['footerNotes']);
  assert.deepEqual(Object.keys(c.emails), ['ricevuta_tessera']);
  assert.equal(hasReceiptSettingsChanges(c), true);
  assert.equal(hasReceiptSettingsChanges(receiptSettingsChanges(base, base)), false);
});

test('salvataggio: parte dal profilo più recente e non rimette il layout o il timbro cambiati da un altro', () => {
  const p = profile();
  const base = receiptSettingsFormFor(p);
  const form = { ...base, config: { ...base.config, legalTaxClause: 'Clausola nuova' } };
  const changes = receiptSettingsChanges(base, form);
  // Nel frattempo un'altra persona ha scelto il layout «ufficiale» e caricato il timbro.
  const latest: AssociationProfile = {
    ...p,
    stampImageDataUrl: 'data:image/png;base64,AAA',
    receiptConfig: { ...base.config, layoutTemplate: 'official', showStamp: true },
  };
  const saved = applyReceiptSettingsChanges(latest, changes);
  assert.equal(saved.receiptConfig?.layoutTemplate, 'official');
  assert.equal(saved.receiptConfig?.showStamp, true);
  assert.equal(saved.stampImageDataUrl, 'data:image/png;base64,AAA');
  assert.equal(saved.receiptConfig?.legalTaxClause, 'Clausola nuova');
});

test('salvataggio dei modelli email: tocca solo il modello cambiato', () => {
  const p: AssociationProfile = {
    ...profile(),
    emailTemplates: {
      ...defaultEmailTemplates(),
      ricevuta_gadget: { ...defaultEmailTemplates().ricevuta_gadget, bodyTemplate: 'Scritto da un altro' },
    },
  };
  const base = receiptSettingsFormFor(profile());
  const form = {
    ...base,
    emails: { ...base.emails, ricevuta_evento: { ...base.emails.ricevuta_evento, bodyTemplate: 'Mio testo' } },
  };
  const saved = applyReceiptSettingsChanges(p, receiptSettingsChanges(base, form));
  assert.equal(saved.emailTemplates?.ricevuta_evento.bodyTemplate, 'Mio testo');
  assert.equal(saved.emailTemplates?.ricevuta_gadget.bodyTemplate, 'Scritto da un altro');
});

test('profilo cambiato altrove mentre scrivo: le voci non toccate si aggiornano, le mie restano', () => {
  const base = receiptSettingsFormFor(profile());
  const form = { ...base, config: { ...base.config, footerNotes: 'Mia nota' } };
  const next = {
    ...base,
    config: { ...base.config, footerNotes: 'Nota altrui', layoutTemplate: 'minimalist' as const },
  };
  const out = rebaseReceiptSettingsForm(base, form, next);
  assert.equal(out.config.footerNotes, 'Mia nota');
  assert.equal(out.config.layoutTemplate, 'minimalist');
});

test('variabile nel testo: aggiunta in fondo con uno spazio; testo vuoto = solo la variabile', () => {
  assert.equal(insertToken('Ricevuto da', '{{genitore}}'), 'Ricevuto da {{genitore}}');
  assert.equal(insertToken('', '{{socio}}'), '{{socio}}');
});

test('opzioni di un menu: separate da virgola, senza spazi e senza vuoti', () => {
  assert.deepEqual(parseOptions(' Acconto 30%, Saldo ,, Quota intera '), ['Acconto 30%', 'Saldo', 'Quota intera']);
});

test('nuovo campo: nome obbligatorio; un menu a tendina vuole almeno un’opzione', () => {
  const draft = {
    label: '',
    template: '{{cf_socio}}',
    type: 'auto_variable' as const,
    position: 'table_row' as const,
    optionsText: '',
  };
  assert.deepEqual(validateNewDynamicField(draft), { label: 'settings.receipts.fields.labelRequired' });
  assert.deepEqual(validateNewDynamicField({ ...draft, label: 'Turno', type: 'editable_select' }), {
    options: 'settings.receipts.fields.optionsRequired',
  });
  assert.deepEqual(validateNewDynamicField({ ...draft, label: 'CF' }), {});
});

test('nuovo campo: un menu senza formula prende la prima opzione; altrimenti {{anno}}', () => {
  const select = buildDynamicField(
    { label: ' Turno ', template: '', type: 'editable_select', position: 'header_box', optionsText: 'Primo, Secondo' },
    'id1',
  );
  assert.deepEqual(select, {
    id: 'id1',
    label: 'Turno',
    valueTemplate: 'Primo',
    fieldType: 'editable_select',
    options: ['Primo', 'Secondo'],
    position: 'header_box',
    enabled: true,
  } satisfies ReceiptDynamicField);
  const text = buildDynamicField(
    { label: 'Nota', template: ' ', type: 'editable_text', position: 'footer_box', optionsText: 'x' },
    'id2',
  );
  assert.equal(text.valueTemplate, '{{anno}}');
  assert.equal(text.options, undefined);
});

test('nuova riga fissa: servono etichetta e testo', () => {
  assert.deepEqual(validateCustomLine('', 'x'), { label: 'settings.receipts.lines.labelRequired' });
  assert.deepEqual(validateCustomLine('Turno', ' '), { value: 'settings.receipts.lines.valueRequired' });
  assert.deepEqual(validateCustomLine('Turno', 'Estivo'), {});
});

test('anteprima: usa il primo socio vero, altrimenti dati di esempio', () => {
  const p = { ...profile(), name: 'ASD Prova', activeYear: 2027 };
  const ctx = samplePlaceholderContext(p, undefined, '2027-05-15');
  assert.equal(ctx.socio, 'Marco Rossi');
  assert.equal(ctx.numero_ricevuta, '2027/R-104');
  assert.equal(ctx.asd_nome, 'ASD Prova');
  const withMember = samplePlaceholderContext(
    p,
    { childName: 'Anna Verdi', parentName: 'Paola' } as never,
    '2027-05-15',
  );
  assert.equal(withMember.socio, 'Anna Verdi');
  assert.equal(withMember.genitore, 'Paola');
});

test('anteprima: campi attivi divisi per posizione, con le variabili sostituite e senza i vuoti', () => {
  const fields: ReceiptDynamicField[] = [
    {
      id: 'a',
      label: 'CF',
      valueTemplate: '{{cf_socio}}',
      fieldType: 'auto_variable',
      position: 'header_box',
      enabled: true,
    },
    {
      id: 'b',
      label: 'Spento',
      valueTemplate: 'x',
      fieldType: 'auto_variable',
      position: 'header_box',
      enabled: false,
    },
    { id: 'c', label: 'Vuoto', valueTemplate: '', fieldType: 'editable_text', position: 'table_row', enabled: true },
    {
      id: 'd',
      label: 'Anno',
      valueTemplate: 'Anno {{anno}}',
      fieldType: 'auto_variable',
      position: 'footer_box',
      enabled: true,
    },
  ];
  const r = resolvePreviewFields(fields, { cf_socio: 'RSS', anno: 2027 });
  assert.deepEqual(r.header, [{ label: 'CF', value: 'RSS' }]);
  assert.deepEqual(r.table, []);
  assert.deepEqual(r.footer, [{ label: 'Anno', value: 'Anno 2027' }]);
});

test('titolo del documento in anteprima: dal modulo, altrimenti quello predefinito', () => {
  const c = defaultReceiptConfig();
  assert.equal(previewBadgeTitle({ ...c, documentTitleQuote: 'Preventivo campo' }, 'preventivo'), 'Preventivo campo');
  assert.equal(previewBadgeTitle({ ...c, documentTitleReminder: '' }, 'sollecito'), 'Promemoria Saldo');
});

test('diciture sconto: aggiunta in cima, senza doppioni (maiuscole comprese)', () => {
  const a = addDiscountLabel(['Riduzione ISEE'], ' Quota Comune ');
  assert.deepEqual(a, { labels: ['Quota Comune', 'Riduzione ISEE'], added: true });
  assert.deepEqual(addDiscountLabel(['Riduzione ISEE'], 'riduzione isee'), {
    labels: ['Riduzione ISEE'],
    added: false,
  });
  assert.deepEqual(removeDiscountLabel(['A', 'B'], 'A'), ['B']);
});

test('valori predefiniti: layout standard, nessuna riga fissa, campi e posizioni di fabbrica', () => {
  const c = defaultReceiptConfig();
  assert.equal(c.layoutTemplate, 'standard');
  assert.deepEqual(c.customLines, []);
  assert.ok((c.dynamicFields ?? []).length > 0);
});

test('receiptTabForIntent: le richieste dalla ricerca e dalla guida aprono la scheda giusta', () => {
  assert.deepEqual(receiptTabForIntent('open-receipt-texts', 3), { tab: 'texts', seq: 3 });
  assert.deepEqual(receiptTabForIntent('open-receipt-stamp', 4), { tab: 'stamp', seq: 4 });
  assert.deepEqual(receiptTabForIntent('open-receipt-email', 5), { tab: 'email', seq: 5 });
  assert.deepEqual(receiptTabForIntent('open-receipt-discounts', 6), { tab: 'discounts', seq: 6 });
  assert.equal(receiptTabForIntent('new-receipt', 7), null);
});

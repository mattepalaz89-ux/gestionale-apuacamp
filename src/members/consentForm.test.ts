import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AssociationProfile, Member } from '../types';
import {
  afterConsentEmailSent,
  consentAttachmentName,
  consentEmailDraft,
  consentPlaceholders,
  isFormEmailSent,
  validateConsentEmail,
  withConsentTemplate,
  withFormEmailSent,
  withFormSigned,
} from './consentForm';

const profile = {
  name: 'ASD Prova',
  president: 'Paola Neri',
  activeYear: 2027,
  fiscalCode: '90000000000',
  iban: '',
  affiliation: 'Affiliata CSEN',
} as unknown as AssociationProfile;

const anna = {
  id: 'm0',
  childName: 'Anna Maria Rossi',
  parentName: 'Luca Rossi',
  parentEmail: 'luca@example.org',
  membershipCardNumber: '26X1',
  expiryDate: '31/12/2027',
  insuranceType: 'Gold',
  childFiscalCode: '',
  parentFiscalCode: '',
  childAddress: '',
} as unknown as Member;

test('consentAttachmentName: nome del PDF come prima', () => {
  assert.equal(consentAttachmentName(anna, 2027), 'Riepilogo_Dati_e_Consensi_Anna_Maria_Rossi_2027.pdf');
});

test('consentPlaceholders: valori di riserva come nella finestra di prima', () => {
  const ctx = consentPlaceholders({ ...anna, parentName: '', membershipCardNumber: '', expiryDate: '' }, profile, '14/12/2026');
  assert.equal(ctx.socio, 'Anna Maria Rossi');
  assert.equal(ctx.genitore, 'Genitore / Tutore');
  assert.equal(ctx.tessera, 'In assegnazione');
  assert.equal(ctx.scadenza_tessera, '31/12/2027');
  assert.equal(ctx.attivita, 'Tesseramento Annuale 2027');
  assert.equal(ctx.asd_nome, 'ASD Prova');
  assert.equal(ctx.presidente, 'Paola Neri');
  assert.equal(ctx.data, '14/12/2026');
});

test('consentEmailDraft: modello predefinito compilato, destinatario il genitore', () => {
  const d = consentEmailDraft(anna, profile, '14/12/2026');
  assert.equal(d.to, 'luca@example.org');
  assert.equal(d.subject, 'ASD Prova - Modulo Riepilogo Dati e Consensi da Firmare per Anna Maria Rossi');
  assert.match(d.body, /^Gentile Luca Rossi,/);
  assert.match(d.subjectTemplate, /\{\{socio\}\}/);
  assert.match(d.bodyTemplate, /\{\{genitore\}\}/);
});

test('consentEmailDraft: usa il modello salvato dall\'associazione', () => {
  const custom = withConsentTemplate(profile, 'Firma per {{socio}}', 'Ciao {{genitore}}');
  const d = consentEmailDraft(anna, custom, '14/12/2026');
  assert.equal(d.subject, 'Firma per Anna Maria Rossi');
  assert.equal(d.body, 'Ciao Luca Rossi');
});

test('withConsentTemplate: cambia solo il modello del modulo, gli altri restano', () => {
  const custom = withConsentTemplate(profile, 'S', 'B');
  const tpl = custom.emailTemplates!;
  assert.equal(tpl.modulo_iscrizione_da_firmare.subjectTemplate, 'S');
  assert.equal(tpl.modulo_iscrizione_da_firmare.bodyTemplate, 'B');
  assert.match(tpl.ricevuta_tessera.subjectTemplate, /\{\{/);
  assert.equal(custom.name, 'ASD Prova');
});

test('validateConsentEmail: vuota o senza @ → errore; valida → null', () => {
  assert.equal(validateConsentEmail(''), 'members.consent.errors.email');
  assert.equal(validateConsentEmail('   '), 'members.consent.errors.email');
  assert.equal(validateConsentEmail('luca.example.org'), 'members.consent.errors.email');
  assert.equal(validateConsentEmail(' luca@example.org '), null);
});

test('isFormEmailSent: il valore esplicito vince, altrimenti conta la data', () => {
  assert.equal(isFormEmailSent({ ...anna, signedFormEmailSent: false, signedFormSentAt: '01/12/2026' }), false);
  assert.equal(isFormEmailSent({ ...anna, signedFormEmailSent: undefined, signedFormSentAt: '01/12/2026' }), true);
  assert.equal(isFormEmailSent({ ...anna, signedFormEmailSent: undefined, signedFormSentAt: '' }), false);
});

test('withFormEmailSent: data di oggi solo se manca; tolta quando non è più inviata', () => {
  assert.equal(withFormEmailSent(anna, true, '14/12/2026').signedFormSentAt, '14/12/2026');
  assert.equal(withFormEmailSent({ ...anna, signedFormSentAt: '01/12/2026' }, true, '14/12/2026').signedFormSentAt, '01/12/2026');
  const off = withFormEmailSent({ ...anna, signedFormEmailSent: true, signedFormSentAt: '01/12/2026' }, false, '14/12/2026');
  assert.equal(off.signedFormEmailSent, false);
  assert.equal(off.signedFormSentAt, undefined);
});

test('withFormSigned: cambia solo lo stato del modulo firmato', () => {
  const m = withFormSigned(anna, true);
  assert.equal(m.formSignedAndArchived, true);
  assert.equal(m.childName, anna.childName);
});

test('afterConsentEmailSent: email del genitore, inviata, data di oggi', () => {
  const m = afterConsentEmailSent({ ...anna, signedFormSentAt: '01/12/2026' }, ' nuova@example.org ', '14/12/2026');
  assert.equal(m.parentEmail, 'nuova@example.org');
  assert.equal(m.signedFormEmailSent, true);
  assert.equal(m.signedFormSentAt, '14/12/2026');
});

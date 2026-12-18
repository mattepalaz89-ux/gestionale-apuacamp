import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formIdFromInput } from './formId';

test("formIdFromInput: dall'indirizzo del modulo in modifica prende l'id", () => {
  assert.equal(formIdFromInput('https://docs.google.com/forms/d/1AbC_d-9xyz/edit'), '1AbC_d-9xyz');
  assert.equal(formIdFromInput('  https://docs.google.com/forms/d/1AbC_d-9xyz/edit#responses '), '1AbC_d-9xyz');
});

test("formIdFromInput: l'id scritto da solo resta com'è, senza spazi", () => {
  assert.equal(formIdFromInput('  form-n  '), 'form-n');
});

test('formIdFromInput: vuoto o di soli spazi → stringa vuota', () => {
  assert.equal(formIdFromInput(''), '');
  assert.equal(formIdFromInput('   '), '');
});

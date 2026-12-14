import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types';
import { searchMembers } from './memberSearch';

// Patch C-1: in «Aggiungi iscritto» si cerca il socio scrivendo, non solo scorrendo l'elenco.
const m = (id: string, childName: string, parentName = ''): Member => ({ id, childName, parentName }) as Member;
const members = [
  m('1', 'Nicolò Bianchi', 'Laura Verdi'),
  m('2', 'Mario Rossi', 'Paolo Rossi'),
  m('3', 'Maria Rossetti', 'Anna Neri'),
  m('4', 'Luca Neri', 'Giulia Neri'),
];
const ids = (list: Member[]) => list.map((x) => x.id);

test('senza accenti e senza maiuscole', () => {
  assert.deepEqual(ids(searchMembers(members, 'nicolo')), ['1']);
  assert.deepEqual(ids(searchMembers(members, 'NICOLÒ')), ['1']);
});

test('più parole in qualsiasi ordine, anche a metà del nome', () => {
  assert.deepEqual(ids(searchMembers(members, 'rossi mario')), ['2']);
  assert.deepEqual(ids(searchMembers(members, 'ross')), ['2', '3']);
});

test('trova anche dal nome del genitore', () => {
  assert.deepEqual(ids(searchMembers(members, 'laura')), ['1']);
  assert.deepEqual(ids(searchMembers(members, 'neri')), ['3', '4']);
});

test('ricerca vuota: nessun risultato; massimo «limit» risultati', () => {
  assert.deepEqual(searchMembers(members, '   '), []);
  assert.deepEqual(ids(searchMembers(members, 'n', 2)), ['1', '3']);
});

test('ogni parola scritta è l’inizio di una parola del nome (12 trova «Socio 12» e «Socio 120», non «Socio 112»)', () => {
  const soci = [m('a', 'Socio 112'), m('b', 'Socio 12'), m('c', 'Socio 120'), m('d', "Anna D'Angelo")];
  assert.deepEqual(ids(searchMembers(soci, 'socio 12')), ['b', 'c']);
  assert.deepEqual(ids(searchMembers(soci, 'angelo')), ['d']);
  assert.deepEqual(ids(searchMembers(soci, 'ngelo')), []);
});

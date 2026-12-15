import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, AssemblyMeeting, AssociationProfile, AssociationRole } from '../types';
import {
  assemblyFromForm,
  changeAssemblyYear,
  emptyAssemblyForm,
  emptyRoleForm,
  governanceCounts,
  minutesFileName,
  minutesText,
  restoreRole,
  roleFormFor,
  roleFromForm,
  roleStatus,
  validateAssemblyForm,
  validateRoleForm,
} from './governancePage';

const today = new Date(2027, 2, 1); // 01/03/2027
const role = (over: Partial<AssociationRole> = {}): AssociationRole => ({
  id: 'r1',
  roleTitle: 'Presidente',
  category: 'consiglio_direttivo',
  personName: 'Anna Bianchi',
  appointmentDate: '2026-01-10',
  expiryDate: '2029-01-10',
  ...over,
});
const asm = (over: Partial<AssemblyMeeting> = {}): AssemblyMeeting => ({
  id: 'a1',
  fiscalYear: 2026,
  title: 'Assemblea 2026',
  type: 'ordinaria_rendiconto',
  scheduledDate: '2027-04-15',
  approvalDeadline: '2027-04-30',
  status: 'da_convocare',
  ...over,
});

describe('cariche', () => {
  it('stato: da verificare, scaduta, in scadenza entro 60 giorni, in carica', () => {
    assert.deepEqual(roleStatus(role({ personName: 'Da verificare' }), today), { kind: 'missing', days: 681 });
    assert.deepEqual(roleStatus(role({ expiryDate: '2027-02-27' }), today), { kind: 'expired', days: -2 });
    assert.deepEqual(roleStatus(role({ expiryDate: '2027-04-30' }), today), { kind: 'expiring', days: 60 });
    assert.deepEqual(roleStatus(role({ expiryDate: '2027-05-01' }), today), { kind: 'ok', days: 61 });
    assert.deepEqual(roleStatus(role({ expiryDate: '' }), today), { kind: 'ok', days: null });
  });

  it('modulo nuovo: nomina oggi, scadenza tra un anno, Consiglio Direttivo', () => {
    const f = emptyRoleForm('2027-03-01');
    assert.equal(f.appointmentDate, '2027-03-01');
    assert.equal(f.expiryDate, '2028-03-01');
    assert.equal(f.category, 'consiglio_direttivo');
    assert.equal(f.title, '');
  });

  it('errori: titolo, persona, date, scadenza prima della nomina', () => {
    const f = { ...emptyRoleForm('2027-03-01'), title: ' ', personName: '', appointmentDate: '' };
    assert.deepEqual(validateRoleForm(f), {
      title: 'governance.roleForm.titleError',
      personName: 'governance.roleForm.personError',
      appointmentDate: 'governance.roleForm.dateError',
    });
    const g = { ...emptyRoleForm('2027-03-01'), title: 'Presidente', personName: 'Anna', expiryDate: '2027-02-01' };
    assert.deepEqual(validateRoleForm(g), { expiryDate: 'governance.roleForm.orderError' });
    assert.deepEqual(validateRoleForm({ ...g, expiryDate: '2028-03-01' }), {});
  });

  it('salva: testi senza spazi; la modifica tiene id e campi non nel modulo', () => {
    const f = {
      ...emptyRoleForm('2027-03-01'),
      title: ' Presidente ',
      personName: ' Anna ',
      phone: ' 333 ',
      notes: ' x ',
    };
    const created = roleFromForm(f);
    assert.equal(created.roleTitle, 'Presidente');
    assert.equal(created.personName, 'Anna');
    assert.equal(created.phone, '333');
    assert.equal(created.notes, 'x');
    assert.equal('id' in created, false);
    const existing = role({ fiscalCode: 'BNCNNA', driveDocumentUrl: 'u' });
    const edited = roleFromForm({ ...roleFormFor(existing), expiryDate: '2030-01-10' }, existing);
    assert.equal(edited.id, 'r1');
    assert.equal(edited.fiscalCode, 'BNCNNA');
    assert.equal(edited.driveDocumentUrl, 'u');
    assert.equal(edited.expiryDate, '2030-01-10');
  });

  it('eliminata e rimessa con «Annulla»: torna al suo posto, una volta sola', () => {
    const a = role();
    const b = role({ id: 'r2', roleTitle: 'Segretario' });
    const c = role({ id: 'r3', roleTitle: 'Tesoriere' });
    const state = { roles: [a, c] } as AppState;
    const back = restoreRole(state, b, 1);
    assert.deepEqual(
      back.roles.map((r) => r.id),
      ['r1', 'r2', 'r3'],
    );
    assert.equal(restoreRole(back, b, 1), back);
  });
});

describe('assemblee', () => {
  it("modulo nuovo: esercizio attivo, titolo e date dell'assemblea di bilancio", () => {
    const f = emptyAssemblyForm(2026);
    assert.equal(f.fiscalYear, '2026');
    assert.equal(f.type, 'ordinaria_rendiconto');
    assert.equal(f.scheduledDate, '2027-04-15');
    assert.equal(f.approvalDeadline, '2027-04-30');
    assert.match(f.title, /Rendiconto Economico-Finanziario 2026$/);
  });

  it("cambiando l'esercizio, titolo e date seguono solo se non sono stati toccati", () => {
    const f = emptyAssemblyForm(2026);
    const g = changeAssemblyYear(f, '2027');
    assert.equal(g.scheduledDate, '2028-04-15');
    assert.match(g.title, /2027$/);
    const h = changeAssemblyYear({ ...f, title: 'Mio titolo', scheduledDate: '2027-05-02' }, '2027');
    assert.equal(h.title, 'Mio titolo');
    assert.equal(h.scheduledDate, '2027-05-02');
    assert.equal(h.approvalDeadline, '2028-04-30');
    assert.equal(changeAssemblyYear(f, '').fiscalYear, '');
  });

  it('errori: esercizio, titolo, date', () => {
    const f = { ...emptyAssemblyForm(2026), fiscalYear: '20x', title: '', scheduledDate: '' };
    assert.deepEqual(validateAssemblyForm(f), {
      fiscalYear: 'governance.asmForm.yearError',
      title: 'governance.asmForm.titleError',
      scheduledDate: 'governance.asmForm.dateError',
    });
    assert.deepEqual(validateAssemblyForm(emptyAssemblyForm(2026)), {});
  });

  it('salva: stato «da convocare», sintesi senza spazi', () => {
    const a = assemblyFromForm({ ...emptyAssemblyForm(2026), summary: ' Bilancio ' });
    assert.equal(a.status, 'da_convocare');
    assert.equal(a.fiscalYear, 2026);
    assert.equal(a.minutesSummary, 'Bilancio');
  });

  it('conteggi: cariche, da sistemare (scadute, in scadenza, da verificare), assemblee da convocare', () => {
    const roles = [
      role(),
      role({ id: 'r2', expiryDate: '2027-01-01' }),
      role({ id: 'r3', personName: 'da verificare' }),
    ];
    const assemblies = [asm(), asm({ id: 'a2', status: 'convocata' }), asm({ id: 'a3', status: 'svolta_approvata' })];
    assert.deepEqual(governanceCounts(roles, assemblies, today), { roles: 3, attention: 2, toConvene: 1 });
  });

  it('verbale: dati della ASD, date come 15/05/2027, sintesi predefinita, nome del file', () => {
    const profile = {
      name: 'ASD Prova',
      fiscalCode: '01234',
      address: 'Via Roma 1',
      president: 'Anna Bianchi',
    } as AssociationProfile;
    const text = minutesText(profile, asm(), new Date(2027, 3, 16));
    assert.match(text, /VERBALE DI ASSEMBLEA \/ RIUNIONE - ASD PROVA/);
    assert.match(text, /Data convocazione \/ svolgimento: 15\/04\/2027/);
    assert.match(text, /Termine statutario approvazione: 30\/04\/2027/);
    assert.match(text, /Approvazione rendiconto economico-finanziario e relazione attività\./);
    assert.match(text, /Il Presidente: Anna Bianchi/);
    assert.match(text, /in data 16\/04\/2027\./);
    assert.equal(minutesFileName(asm({ title: 'Assemblea è 2026' })), 'Verbale_2026_Assemblea___2026.txt');
  });
});

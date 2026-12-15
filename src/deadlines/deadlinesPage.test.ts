import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AssemblyMeeting, AssociationProfile, CriticalDeadlineItem } from '../types';
import {
  deadlineCounts,
  deadlineFormFor,
  deleteCustomDeadline,
  filterDeadlines,
  hiddenDeadlinesCount,
  hideProposedDeadline,
  postponeDeadline,
  referenceDateFor,
  resolveDeadline,
  restoreCustomDeadline,
  restoreHiddenDeadlines,
  saveDeadlineForm,
  toggleDeadlineDone,
  unhideProposedDeadline,
  validateDeadlineForm,
  type DeadlineForm,
} from './deadlinesPage';

const TODAY = '2027-03-10';
const profile = (over: Partial<AssociationProfile> = {}): AssociationProfile =>
  ({ name: 'ASD', activeYear: 2027, ...over }) as AssociationProfile;
const item = (over: Partial<CriticalDeadlineItem>): CriticalDeadlineItem =>
  ({
    id: 'x',
    title: 'X',
    description: 'd',
    dueDate: '2027-04-01',
    dueDateLabel: '',
    category: 'fisco_inps',
    recurrence: 'annuale',
    daysRemaining: 10,
    temporalProgressPercent: 0,
    yearPositionPercent: 0,
    status: 'urgent',
    isCompleted: false,
    actionTab: 'cashflow',
    actionLabel: 'Apri',
    ...over,
  }) as CriticalDeadlineItem;
const ids = 0;
const makeId = () => `custom-dl-${ids + 1}`;

describe('aggiornatori del profilo', () => {
  it('segna fatta e la riapre; aggiorna anche la nota salvata', () => {
    const p = profile({ deadlineOverrides: { a: { deadlineId: 'a', isCompleted: false, updatedAt: TODAY } } });
    const done = toggleDeadlineDone(p, 'a');
    assert.deepEqual(done.completedDeadlineIds, ['a']);
    assert.equal(done.deadlineOverrides?.a.isCompleted, true);
    const open = toggleDeadlineDone(done, 'a');
    assert.deepEqual(open.completedDeadlineIds, []);
    assert.equal(open.deadlineOverrides?.a.isCompleted, false);
  });

  it('risolvi con nota: completata, nota predefinita se vuota', () => {
    const p = resolveDeadline(profile(), 'a', '  ', TODAY);
    assert.deepEqual(p.completedDeadlineIds, ['a']);
    assert.equal(p.deadlineOverrides?.a.resolutionNote, 'Risolto e archiviato');
    assert.equal(p.deadlineOverrides?.a.isCompleted, true);
    assert.equal(
      resolveDeadline(profile(), 'a', 'Pagato F24', TODAY).deadlineOverrides?.a.resolutionNote,
      'Pagato F24',
    );
  });

  it('rimanda: nuova data, non più completata, nota con la data 15/05/2027', () => {
    const p = postponeDeadline(profile({ completedDeadlineIds: ['a'] }), 'a', '2027-05-15', '', TODAY);
    assert.deepEqual(p.completedDeadlineIds, []);
    assert.equal(p.deadlineOverrides?.a.customDueDate, '2027-05-15');
    assert.equal(p.deadlineOverrides?.a.isCompleted, false);
    assert.equal(p.deadlineOverrides?.a.resolutionNote, 'Rimandata al 15/05/2027');
  });

  it('nascondi una proposta, toglila dalle nascoste, ripristina tutte', () => {
    const p = hideProposedDeadline(hideProposedDeadline(profile(), 'a', TODAY), 'b', TODAY);
    assert.equal(hiddenDeadlinesCount(p), 2);
    assert.equal(hiddenDeadlinesCount(unhideProposedDeadline(p, 'a')), 1);
    assert.equal(hiddenDeadlinesCount(restoreHiddenDeadlines(p)), 0);
  });

  it('elimina una scadenza manuale completata e la rimette al suo posto con lo stato', () => {
    const c1 = { id: 'c1', title: 'Uno', description: '', dueDate: '2027-06-01', category: 'fisco_inps' as const };
    const c2 = { id: 'c2', title: 'Due', description: '', dueDate: '2027-07-01', category: 'fisco_inps' as const };
    const p = profile({ customDeadlines: [c1, c2], completedDeadlineIds: ['c2'] });
    const gone = deleteCustomDeadline(p, 'c2');
    assert.deepEqual(
      gone.customDeadlines?.map((c) => c.id),
      ['c1'],
    );
    assert.deepEqual(gone.completedDeadlineIds, []);
    const back = restoreCustomDeadline(gone, c2, 1, true);
    assert.deepEqual(
      back.customDeadlines?.map((c) => c.id),
      ['c1', 'c2'],
    );
    assert.deepEqual(back.completedDeadlineIds, ['c2']);
    assert.equal(restoreCustomDeadline(back, c2, 1, true), back, 'già presente: nessun cambiamento');
  });
});

describe('modulo della scadenza', () => {
  const form = (over: Partial<DeadlineForm> = {}): DeadlineForm => ({
    ...deadlineFormFor({ kind: 'new' }, profile(), TODAY),
    title: 'Bando Sport',
    dueDate: '2027-11-30',
    ...over,
  });

  it("nuova: bando di default, 31/12 dell'anno, crea anche il bando", () => {
    const f = deadlineFormFor({ kind: 'new' }, profile(), TODAY);
    assert.equal(f.category, 'bandi_contributi');
    assert.equal(f.dueDate, '2027-12-31');
    assert.equal(f.createGrant, true);
  });

  it('errori: titolo, data, importo del bando', () => {
    assert.deepEqual(validateDeadlineForm(form({ title: ' ', dueDate: '' })), {
      title: 'deadlines.form.titleError',
      dueDate: 'deadlines.form.dateError',
    });
    assert.deepEqual(validateDeadlineForm(form({ amount: 'abc' })), { amount: 'deadlines.form.amountError' });
    assert.deepEqual(validateDeadlineForm(form({ amount: 'abc', createGrant: false, category: 'fisco_inps' })), {});
  });

  it('salva una nuova scadenza di bando e prepara il bando', () => {
    const r = saveDeadlineForm(
      profile(),
      [],
      { kind: 'new' },
      form({ amount: '2500,50', promoter: 'Regione' }),
      TODAY,
      makeId,
    );
    const saved = r.profile.customDeadlines?.[0];
    assert.equal(saved?.title, 'Bando Sport');
    assert.equal(saved?.promoter, 'Regione');
    assert.equal(saved?.requestedAmount, 2500.5);
    assert.equal(r.grant?.submissionDeadline, '2027-11-30');
    assert.equal(r.grant?.requestedAmount, 2500.5);
    assert.equal(r.grant?.status, 'in_preparazione');
  });

  it('nuova di altra categoria: niente bando', () => {
    const r = saveDeadlineForm(profile(), [], { kind: 'new' }, form({ category: 'fisco_inps' }), TODAY, makeId);
    assert.equal(r.grant, undefined);
    assert.equal(r.profile.customDeadlines?.[0].promoter, undefined);
  });

  it('modifica di una manuale', () => {
    const c1 = { id: 'c1', title: 'Uno', description: 'x', dueDate: '2027-06-01', category: 'fisco_inps' as const };
    const p = profile({ customDeadlines: [c1] });
    const f = deadlineFormFor({ kind: 'custom', id: 'c1' }, p, TODAY);
    assert.equal(f.title, 'Uno');
    assert.equal(f.createGrant, false);
    const r = saveDeadlineForm(p, [], { kind: 'custom', id: 'c1' }, { ...f, title: 'Uno bis' }, TODAY, makeId);
    assert.equal(r.profile.customDeadlines?.[0].title, 'Uno bis');
    assert.equal(r.profile.customDeadlines?.length, 1);
  });

  it("modifica di una proposta: data scelta dall'ASD; l'assemblea di bilancio segue la data", () => {
    const it0 = item({
      id: 'std-assemblea-bilancio',
      title: 'Assemblea',
      description: '[Nota registrata: "ok"] — Approvare',
      category: 'bilancio_governance',
    });
    const asm = { id: 'as1', type: 'ordinaria_rendiconto', title: 'Rendiconto' } as AssemblyMeeting;
    const f = deadlineFormFor({ kind: 'proposed', item: it0 }, profile(), TODAY);
    assert.equal(f.description, 'Approvare');
    const r = saveDeadlineForm(
      profile(),
      [asm],
      { kind: 'proposed', item: it0 },
      { ...f, dueDate: '2027-04-28' },
      TODAY,
      makeId,
    );
    const ov = r.profile.deadlineOverrides?.['std-assemblea-bilancio'];
    assert.equal(ov?.customDueDate, '2027-04-28');
    assert.equal(ov?.isPermanentDateChange, true);
    assert.equal(r.assembly?.scheduledDate, '2027-04-28');
    assert.equal(r.assembly?.approvalDeadline, '2027-04-28');
  });
});

describe('elenco', () => {
  const list = [
    item({ id: 'a', category: 'fisco_inps', status: 'overdue', daysRemaining: -2 }),
    item({ id: 'b', category: 'bandi_contributi', status: 'urgent' }),
    item({ id: 'c', category: 'fisco_inps', status: 'completed', isCompleted: true }),
  ];

  it('filtra per categoria e nasconde le completate', () => {
    assert.deepEqual(
      filterDeadlines(list, { category: 'ALL', showResolved: true }).map((d) => d.id),
      ['a', 'b', 'c'],
    );
    assert.deepEqual(
      filterDeadlines(list, { category: 'fisco_inps', showResolved: false }).map((d) => d.id),
      ['a'],
    );
  });

  it('conta scadute, urgenti e completate', () => {
    assert.deepEqual(deadlineCounts(list), { overdue: 1, urgent: 1, done: 1 });
  });

  it("data simulata: 25/01, 22/04, 30/08 dell'anno attivo; altrimenti oggi", () => {
    const now = new Date(2027, 2, 10);
    assert.equal(referenceDateFor('real', 2027, now), now);
    assert.deepEqual(referenceDateFor('sim_affiliazione', 2027, now), new Date(2027, 0, 25));
    assert.deepEqual(referenceDateFor('sim_bilancio', 2027, now), new Date(2027, 3, 22));
    assert.deepEqual(referenceDateFor('sim_fisco_settembre', 2027, now), new Date(2027, 7, 30));
  });
});

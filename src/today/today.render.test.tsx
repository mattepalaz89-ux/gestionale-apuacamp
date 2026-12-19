import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CriticalDeadlineItem, EventItem, NotificationItem, PreEventBriefing } from '../types';
import { calculateCashTotals } from '../utils/finance';
import { AlertItem } from './AlertItem';
import { AlertList } from './AlertList';
import { NextDeadlines } from './NextDeadlines';
import { ResolvedArchive } from './ResolvedArchive';
import { TodaySummary } from './TodaySummary';
import { UpcomingEvents } from './UpcomingEvents';
import { postponedRecord, resolvedRecord } from './overview';

// Redesign tappa 2b-4 — pagina Oggi (NOT-01, NOT-04…09, SCA-01, CRU-04).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]));
const noop = () => {};

const notif = (over: Partial<NotificationItem> & Pick<NotificationItem, 'id'>): NotificationItem => ({
  type: 'warning',
  category: 'tessere',
  title: `Avviso ${over.id}`,
  description: `Descrizione ${over.id}`,
  date: '2027-02-01',
  ...over,
});

describe('TodaySummary', () => {
  const totals = calculateCashTotals([], 700, 400, 300, { initialPaypal: 0 });
  const html = renderToStaticMarkup(
    <TodaySummary
      summary={{ urgent: 2, toCheck: 2, unpaidAmount: 120, unpaidBookings: 2 }}
      totals={totals}
      onOpenCash={noop}
      onShowAlerts={noop}
    />,
  );

  it('mostra urgenti, da controllare, saldi da incassare e saldo di cassa', () => {
    const all = text(html);
    assert.match(all, /Urgenti 2 da sistemare subito/);
    assert.match(all, /Da controllare 2/);
    assert.match(all, /Saldi da incassare 120,00\s€ 2 iscrizioni/);
    assert.match(all, /In cassa 700,00\s€/);
  });

  it('urgenti, da controllare e saldi si aprono con un clic (E-1)', () => {
    assert.deepEqual(buttons(html), [
      'Urgenti 2 da sistemare subito Vedi gli avvisi',
      'Da controllare 2 avvisi e promemoria Vedi gli avvisi',
      'Saldi da incassare 120,00 € 2 iscrizioni Vedi gli avvisi',
      'Apri la Cassa',
    ]);
    assert.match(html, /id="btn-today-show-urgent"/);
    assert.match(html, /id="btn-today-show-to-check"/);
    assert.match(html, /id="btn-today-show-unpaid"/);
  });
});

describe('AlertList', () => {
  const list = [
    notif({ id: 'u1', type: 'urgent', category: 'duplicati', title: 'Possibile duplicato' }),
    notif({ id: 'w1', category: 'tessere' }),
    notif({ id: 'i1', type: 'info', category: 'tessere' }),
  ];
  const render = (notifications: NotificationItem[], filter: 'ALL' | 'staff_soglie' = 'ALL') =>
    renderToStaticMarkup(
      <AlertList
        notifications={notifications}
        archiveCount={1}
        filter={filter}
        onFilterChange={noop}
        expandedId={null}
        onToggle={noop}
        renderExpanded={() => null}
      />,
    );

  it('filtri con i numeri, solo categorie presenti, archivio in fondo', () => {
    const html = render(list);
    assert.deepEqual(buttons(html).slice(0, 6), [
      'Tutti (3)',
      'Urgenti (1)',
      'Da controllare (2)',
      'Duplicati in cassa (1)',
      'Tessere e assicurazioni (2)',
      'Risolti e rimandati (1)',
    ]);
    assert.match(html, /id="tab-notif-ALL"[^>]*aria-pressed="true"/);
    assert.match(html, /id="tab-notif-duplicati"/);
    assert.match(html, /id="tab-notif-resolved-archive"/);
    assert.doesNotMatch(html, /tab-notif-staff_soglie/);
  });

  it('ogni riga ha lo stato scritto e si apre con un pulsante', () => {
    const html = render(list);
    assert.match(text(html), /Urgente Possibile duplicato 2027-02-01/);
    assert.match(text(html), /Informazione Avviso i1/);
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 3);
  });

  it('25 avvisi: ne mostra 20 e "Mostra altri"', () => {
    const many = Array.from({ length: 25 }, (_, i) => notif({ id: `n${i}` }));
    const html = render(many);
    assert.equal((html.match(/aria-expanded=/g) ?? []).length, 20);
    assert.ok(buttons(html).includes('Mostra altri 5'));
    assert.match(text(html), /Ne vedi 20 su 25/);
  });

  it('vuoti: tutto in regola, oppure nessun avviso nella categoria scelta', () => {
    assert.match(text(render([])), /Niente da fare: tutto in regola/);
    const html = render(list, 'staff_soglie');
    assert.match(text(html), /Nessun avviso in questa categoria/);
    assert.match(html, /id="tab-notif-staff_soglie"[^>]*aria-pressed="true"/);
  });
});

describe('AlertItem aperto', () => {
  const render = (n: NotificationItem, actionLabel: string | null) =>
    renderToStaticMarkup(
      <AlertItem notification={n} actionLabel={actionLabel} onAction={noop} onResolve={noop} onPostpone={noop} />,
    );

  it('descrizione, collegamento, Segna risolto e Rimanda con gli id di prima', () => {
    const html = render(notif({ id: 'g1', targetType: 'governance' }), 'Vai ad Assemblee');
    assert.match(text(html), /Descrizione g1/);
    assert.deepEqual(buttons(html), ['Vai ad Assemblee', 'Segna risolto', 'Rimanda']);
    assert.match(html, /id="btn-notif-resolve-g1"/);
    assert.match(html, /id="btn-notif-postpone-g1"/);
  });

  it('scadenza manuale: porta a Scadenze, niente Elimina qui', () => {
    const html = render(
      notif({ id: 'c1', targetType: 'custom_deadline', targetId: 'x', isCustomDeadline: true }),
      'Apri Scadenze',
    );
    assert.ok(buttons(html).includes('Apri Scadenze'));
    assert.ok(!buttons(html).some((b) => /Elimina|Modifica/.test(b)));
  });

  it('senza destinazione: solo Segna risolto e Rimanda', () => {
    assert.deepEqual(buttons(render(notif({ id: 't1', targetType: 'transaction' }), null)), [
      'Segna risolto',
      'Rimanda',
    ]);
  });
});

describe('ResolvedArchive', () => {
  it('stato scritto, titolo, data, nota e Riapri', () => {
    const html = renderToStaticMarkup(
      <ResolvedArchive
        items={[
          {
            notification: notif({ id: 'a', title: 'Saldo di Luca' }),
            record: resolvedRecord('a', 'Saldo di Luca', 'incassato', '2027-01-31'),
          },
          { record: postponedRecord('gone', 'Evento cancellato', '2027-02-04', '', '2027-01-31') },
        ]}
        onReopen={noop}
      />,
    );
    const all = text(html);
    assert.match(all, /Risolto Saldo di Luca Aggiornato il 2027-01-31 Nota: incassato/);
    assert.match(all, /Rimandato al 2027-02-04 Evento cancellato/);
    assert.match(html, /id="btn-notif-reopen-a"/);
    assert.match(html, /id="btn-notif-reopen-gone"/);
  });

  it('vuoto', () => {
    assert.match(
      text(renderToStaticMarkup(<ResolvedArchive items={[]} onReopen={noop} />)),
      /Nessun avviso risolto o rimandato/,
    );
  });
});

describe('UpcomingEvents', () => {
  const b = (id: string, days: number, over: Partial<PreEventBriefing> = {}): PreEventBriefing => ({
    event: { id, name: `Uscita ${id}`, date: '2027-02-03' } as EventItem,
    daysUntilEvent: days,
    totalConfirmed: 4,
    missingOrExpiredCardList: [],
    allergiesList: [],
    specialNeedsList: [],
    noPhotoConsentList: [],
    pendingEmailsList: [],
    allParticipants: [],
    ...over,
  });
  const two = [{}, {}] as PreEventBriefing['allergiesList'];

  it('oggi / tra n giorni, iscritti, solo i segnali presenti', () => {
    const html = renderToStaticMarkup(
      <UpcomingEvents briefings={[b('a', 0), b('b', 3, { allergiesList: two })]} onOpenEvents={noop} />,
    );
    const all = text(html);
    assert.match(all, /Uscita a 03\/02\/2027 · oggi · 4 iscritti/);
    assert.match(all, /Uscita b 03\/02\/2027 · tra 3 giorni · 4 iscritti 2 con allergie/);
    assert.doesNotMatch(all, /senza consenso foto|email da inviare|senza tessera/);
    assert.deepEqual(buttons(html), ['Apri Eventi']);
  });

  it('vuoto', () => {
    assert.match(
      text(renderToStaticMarkup(<UpcomingEvents briefings={[]} onOpenEvents={noop} />)),
      /Nessun evento in programma/,
    );
  });
});

describe('NextDeadlines', () => {
  const d = (id: string, daysRemaining: number): CriticalDeadlineItem =>
    ({
      id,
      title: `Scadenza ${id}`,
      dueDateLabel: `Data ${id}`,
      daysRemaining,
      isCompleted: false,
    }) as CriticalDeadlineItem;

  it('stato scritto e pulsanti verso Scadenze', () => {
    const html = renderToStaticMarkup(
      <NextDeadlines deadlines={[d('a', -2), d('b', 0), d('c', 5)]} onOpenDeadlines={noop} />,
    );
    const all = text(html);
    assert.match(all, /Scadenza a Data a Scaduta da 2 giorni/);
    assert.match(all, /Scadenza b Data b Oggi/);
    assert.match(all, /Scadenza c Data c Tra 5 giorni/);
    assert.deepEqual(buttons(html), ['Tutte le scadenze', 'Nuova scadenza']);
  });

  it('vuoto', () => {
    assert.match(
      text(renderToStaticMarkup(<NextDeadlines deadlines={[]} onOpenDeadlines={noop} />)),
      /Nessuna scadenza aperta per quest'anno/,
    );
  });
});

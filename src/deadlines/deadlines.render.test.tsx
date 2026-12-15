import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CriticalDeadlineItem } from '../types';
import { DeadlinesList, deadlineRowMenuItems, remainingLabel, type DeadlineRowHandlers } from './DeadlinesList';
import { DeadlineFormPanel, DeadlinesTimeline, PostponeDeadlineForm, shiftIso } from './DeadlineForms';
import { deadlineFormFor } from './deadlinesPage';

// Redesign tappa 2b-8 — pagina Scadenze.

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const handlers: DeadlineRowHandlers = {
  onToggle: noop,
  onResolve: noop,
  onPostpone: noop,
  onEdit: noop,
  onDelete: noop,
  onHide: noop,
  onOpenTab: noop,
};
const dl = (over: Partial<CriticalDeadlineItem>): CriticalDeadlineItem => ({
  id: 'std-x',
  title: 'Versamento F24',
  description: '[Nota registrata: "Pagato in banca"] — Ritenute del mese',
  dueDate: '2027-05-15',
  dueDateLabel: '',
  category: 'fisco_inps',
  recurrence: 'mensile',
  daysRemaining: 5,
  temporalProgressPercent: 0,
  yearPositionPercent: 0,
  status: 'urgent',
  isCompleted: false,
  actionTab: 'cashflow',
  actionLabel: 'Apri la Cassa',
  ...over,
});

describe('DeadlinesList', () => {
  it('riga: casella con nome, data 15/05/2027, giorni, categoria, nota a parte, azione collegata', () => {
    const html = renderToStaticMarkup(
      <DeadlinesList rows={[dl({})]} limit={12} onShowAll={noop} handlers={handlers} />,
    );
    const s = text(html);
    assert.match(html, /aria-label="Fatta: Versamento F24"/);
    assert.match(s, /15\/05\/2027 · Tra 5 giorni · Fisco e INPS/);
    assert.match(s, /Urgente/);
    assert.match(s, /Ritenute del mese/);
    assert.match(s, /Pagato in banca/);
    assert.doesNotMatch(s, /Nota registrata/);
    assert.match(s, /Apri la Cassa/);
    assert.match(html, /aria-label="Altre azioni per Versamento F24"/);
  });

  it('scaduta, oggi, fatta', () => {
    assert.equal(remainingLabel(dl({ daysRemaining: -1 })), 'Scaduta da 1 giorno');
    assert.equal(remainingLabel(dl({ daysRemaining: 0 })), 'Scade oggi');
    const done = text(
      renderToStaticMarkup(
        <DeadlinesList
          rows={[dl({ isCompleted: true, status: 'completed' })]}
          limit={12}
          onShowAll={noop}
          handlers={handlers}
        />,
      ),
    );
    assert.match(done, /Fatta/);
    assert.doesNotMatch(done, /Tra 5 giorni|Apri la Cassa/);
  });

  it('prime 12, poi «Mostra tutte»; elenco vuoto', () => {
    const rows = Array.from({ length: 13 }, (_, i) => dl({ id: `d${i}` }));
    const html = renderToStaticMarkup(<DeadlinesList rows={rows} limit={12} onShowAll={noop} handlers={handlers} />);
    assert.equal(html.match(/data-testid="deadline-row-/g)?.length, 12);
    assert.match(text(html), /Mostra tutte \(13\)/);
    assert.match(
      text(renderToStaticMarkup(<DeadlinesList rows={[]} limit={12} onShowAll={noop} handlers={handlers} />)),
      /Nessuna scadenza da mostrare/,
    );
  });

  it('menu della riga: proposta = Nascondi, manuale = Elimina; fatta senza «con una nota»', () => {
    assert.deepEqual(
      deadlineRowMenuItems(dl({}), handlers).map((i) => i.label),
      ['Fatta, con una nota', 'Rimanda', 'Modifica', 'Nascondi'],
    );
    assert.deepEqual(
      deadlineRowMenuItems(dl({ isCustom: true, isCompleted: true }), handlers).map((i) => i.label),
      ['Rimanda', 'Modifica', 'Elimina'],
    );
  });
});

describe('pannelli', () => {
  it('nuova: categoria, bando con ente e importo; proposta: niente categoria né bando', () => {
    const form = deadlineFormFor({ kind: 'new' }, { activeYear: 2027 } as never, '2027-03-10');
    const created = text(
      renderToStaticMarkup(
        <DeadlineFormPanel initial={form} isNew isProposed={false} onSubmit={noop} onCancel={noop} />,
      ),
    );
    for (const label of [
      'Categoria',
      'Titolo',
      'Data',
      'Crea anche il bando in Bandi',
      'Ente',
      'Importo richiesto (€)',
      'Salva la scadenza',
    ]) {
      assert.ok(created.includes(label), label);
    }
    const proposed = text(
      renderToStaticMarkup(
        <DeadlineFormPanel initial={form} isNew={false} isProposed onSubmit={noop} onCancel={noop} />,
      ),
    );
    assert.match(proposed, /scadenza proposta/);
    assert.doesNotMatch(proposed, /Categoria|Crea anche il bando/);
  });

  it('rimanda: +7 giorni dalla data della scadenza', () => {
    assert.equal(shiftIso('2027-12-28', 7), '2028-01-04');
    const html = renderToStaticMarkup(
      <PostponeDeadlineForm item={dl({})} today="2027-05-10" onSubmit={noop} onCancel={noop} />,
    );
    assert.match(html, /value="2027-05-22"/);
    assert.match(text(html), /\+30 giorni/);
  });

  it("linea del tempo: barra dell'anno e scadenze per mese con la data 15/05/2027", () => {
    const s = text(
      renderToStaticMarkup(
        <DeadlinesTimeline year={2027} percent={36} items={[dl({})]} preset="real" onPreset={noop} />,
      ),
    );
    assert.match(s, /Anno 2027: passato il 36%/);
    assert.match(s, /Mag 15\/05\/2027 Versamento F24/);
    assert.match(s, /Il 25\/01 \(affiliazione\)/);
  });
});

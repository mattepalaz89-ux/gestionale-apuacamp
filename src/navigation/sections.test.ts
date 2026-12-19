import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOTTOM_BAR,
  CATEGORIES,
  DEFAULT_SECTION_ID,
  SECTIONS,
  SETTINGS_ENTRY_ID,
  getSection,
  sectionForLegacyTab,
  sectionsByCategory,
  type NavTab,
} from './sections';
import { t } from '../i18n';

// Redesign tappa 2a — Un solo elenco descrive tutte le pagine: da qui nascono menu,
// ricerca, titoli e barra in basso. Aggiungere una funzione = aggiungere una voce.

const NAV_TABS: NavTab[] = [
  'dashboard', 'cashflow', 'members', 'cards', 'events', 'gadgets',
  'grants', 'staff', 'governance', 'receipts_config', 'notifications', 'backup',
];

describe('elenco delle sezioni', () => {
  it('ogni sezione ha id unico, titolo non vuoto, icona, categoria esistente', () => {
    const ids = SECTIONS.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    const categories = new Set(CATEGORIES.map((c) => c.id));
    for (const s of SECTIONS) {
      assert.ok(t(s.titleKey).trim().length > 0 && t(s.titleKey) !== s.titleKey, `${s.id}: titolo mancante`);
      assert.ok(s.icon, `${s.id}: icona mancante`);
      assert.ok(categories.has(s.category), `${s.id}: categoria ${s.category}`);
      assert.ok(s.keywords.length > 0, `${s.id}: nessuna parola chiave`);
    }
  });

  it('categorie e sezioni nell\'ordine della mappa', () => {
    assert.deepEqual(
      CATEGORIES.map((c) => c.id),
      ['oggi', 'andamento', 'persone', 'attivita', 'soldi', 'associazione', 'impostazioni'],
    );
    assert.deepEqual(
      sectionsByCategory().flatMap((g) => g.sections.map((s) => s.id)),
      [
        'oggi', 'andamento', 'soci', 'tessere', 'staff', 'eventi', 'gadget', 'cassa', 'ricevute', 'buoni',
        'scadenze', 'assemblee', 'bandi', 'dati-associazione', 'ricevute-email', 'drive-backup',
        'anno-archivio', 'importa-esporta', 'azzera',
      ],
    );
    const labelled = CATEGORIES.filter((c) => c.titleKey).map((c) => t(c.titleKey!));
    assert.deepEqual(labelled, ['Persone', 'Attività', 'Soldi', 'Associazione', 'Impostazioni']);
  });

  it('nomi brevi: niente "&", al massimo 3 parole', () => {
    for (const s of SECTIONS) {
      const title = t(s.titleKey);
      assert.doesNotMatch(title, /&/, title);
      assert.ok(title.split(/\s+/).length <= 3, title);
    }
  });

  it('ogni pagina di oggi (NavTab) porta a una sezione esistente', () => {
    const expected: Record<NavTab, string> = {
      dashboard: 'andamento', cashflow: 'cassa', members: 'soci', cards: 'tessere', events: 'eventi',
      gadgets: 'gadget', grants: 'bandi', staff: 'staff', governance: 'assemblee',
      receipts_config: 'ricevute-email', notifications: 'oggi', backup: 'drive-backup',
    };
    for (const tab of NAV_TABS) {
      const id = sectionForLegacyTab(tab);
      assert.equal(id, expected[tab], tab);
      assert.equal(getSection(id).id, id);
    }
  });

  it('ogni vista di oggi ha almeno una sezione, più la pagina Scadenze', () => {
    const views = new Set(SECTIONS.map((s) => s.view));
    for (const tab of NAV_TABS) assert.ok(views.has(tab), tab);
    assert.ok(views.has('deadlines'));
  });

  it('parti delle pagine contenitore', () => {
    const partsOf = (view: string) => SECTIONS.filter((s) => s.view === view).map((s) => s.part);
    assert.deepEqual(partsOf('backup'), ['association', 'drive', 'year', 'import-export', 'reset']);
    assert.deepEqual(partsOf('receipts_config'), ['registry', 'receipt-settings']);
  });

  it('azioni cercabili: id unici, titolo, parole chiave, intent dove serve', () => {
    for (const s of SECTIONS) {
      const ids = s.actions.map((a) => a.id);
      assert.equal(new Set(ids).size, ids.length, s.id);
      for (const a of s.actions) {
        assert.ok(t(a.titleKey) !== a.titleKey, `${s.id}/${a.id}: titolo mancante`);
        assert.ok(a.keywords.length > 0, `${s.id}/${a.id}: nessuna parola chiave`);
      }
    }
    const action = (sectionId: Parameters<typeof getSection>[0], id: string) =>
      getSection(sectionId).actions.find((a) => a.id === id);
    assert.equal(action('cassa', 'registra-incasso')?.intent, 'new-transaction');
    assert.equal(action('cassa', 'registra-spesa')?.intent, 'new-expense');
    assert.equal(action('anno-archivio', 'cambia-anno')?.intent, 'open-year-picker');
  });

  it('barra in basso: Oggi, Eventi, + Incasso, Andamento, Menu', () => {
    assert.deepEqual(BOTTOM_BAR, [
      { kind: 'section', sectionId: 'oggi' },
      { kind: 'section', sectionId: 'eventi' },
      { kind: 'quick-income' },
      { kind: 'section', sectionId: 'andamento' },
      { kind: 'menu' },
    ]);
  });

  it('pagina d\'apertura e collegamento alle impostazioni', () => {
    assert.equal(DEFAULT_SECTION_ID, 'andamento');
    assert.equal(getSection(SETTINGS_ENTRY_ID).category, 'impostazioni');
  });
});

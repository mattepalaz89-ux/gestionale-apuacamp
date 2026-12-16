import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { SectionNav } from './SectionNav';
import { BottomBar } from './BottomBar';
import { PageHeader } from './PageHeader';
import { GuidePanel } from './GuidePanel';
import { getPageGuide } from '../utils/pageGuides';
import { t } from '../i18n';

// Redesign tappa 2a — Menu delle sezioni e barra in basso.

const noop = () => {};
const buttons = (html: string): string[] => html.match(/<button[\s\S]*?<\/button>/g) ?? [];
const text = (fragment: string): string => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

describe('SectionNav', () => {
  const html = renderToStaticMarkup(
    <SectionNav activeSectionId="cassa" badges={{ members: 250 }} onNavigate={noop} />,
  );
  const items = buttons(html);

  it('è un nav con etichetta e 18 voci', () => {
    assert.match(html, new RegExp(`<nav[^>]*aria-label="${t('nav.mainLabel')}"`));
    assert.equal(items.length, 18);
  });

  it('solo la voce attiva (Cassa) ha aria-current="page"', () => {
    const current = items.filter((b) => b.includes('aria-current="page"'));
    assert.equal(current.length, 1);
    assert.equal(text(current[0]), 'Cassa');
  });

  it('la voce Soci mostra il numero dei soci', () => {
    const soci = items.find((b) => text(b).startsWith('Soci'));
    assert.ok(soci);
    assert.equal(text(soci), 'Soci 250');
  });

  it('un numero a zero o assente non compare', () => {
    const zero = renderToStaticMarkup(
      <SectionNav activeSectionId="oggi" badges={{ members: 0 }} onNavigate={noop} />,
    );
    const soci = buttons(zero).find((b) => text(b).startsWith('Soci'));
    assert.equal(text(soci ?? ''), 'Soci');
  });

  it('le 5 etichette di categoria compaiono in ordine', () => {
    const labels = (['persone', 'attivita', 'soldi', 'associazione', 'impostazioni'] as const).map((c) =>
      t(`nav.categories.${c}`),
    );
    const positions = labels.map((l) => html.indexOf(`>${l}<`));
    assert.ok(positions.every((p) => p >= 0), `etichette mancanti: ${labels.join(', ')}`);
    assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  });

  it('ogni voce ha un\'icona e almeno 44 px di altezza', () => {
    for (const b of items) {
      assert.match(b, /<svg/);
      assert.match(b, /min-h-11/);
    }
  });
});

describe('BottomBar', () => {
  const html = renderToStaticMarkup(
    <BottomBar
      activeSectionId="eventi"
      badges={{ notifications: 3 }}
      onNavigate={noop}
      onQuickIncome={noop}
      onOpenMenu={noop}
      menuOpen={false}
    />,
  );
  const items = buttons(html);

  it('5 pulsanti con le etichette brevi, Oggi con il suo numero', () => {
    assert.equal(items.length, 5);
    assert.deepEqual(items.map(text), ['Oggi 3', 'Eventi', 'Incasso', 'Andamento', 'Menu']);
  });

  it('è un nav etichettato e non si stampa', () => {
    assert.match(html, new RegExp(`<nav[^>]*aria-label="${t('nav.bottomLabel')}"`));
    assert.match(html, /<nav[^>]*class="[^"]*\bno-print\b/);
  });

  it('la voce attiva (Eventi) ha aria-current; Menu dichiara aria-expanded', () => {
    const current = items.filter((b) => b.includes('aria-current="page"'));
    assert.deepEqual(current.map(text), ['Eventi']);
    const menu = items[4];
    assert.match(menu, /aria-expanded="false"/);
  });
});

describe('PageHeader', () => {
  const html = renderToStaticMarkup(
    <PageHeader sectionId="ricevute" onOpenGuide={noop}>
      <span>controlli</span>
    </PageHeader>,
  );

  it('titolo h1 della sezione con la sua icona, e non si stampa', () => {
    assert.match(html, /<header[^>]*class="[^"]*\bno-print\b/);
    assert.match(html, /<h1[^>]*>[\s\S]*Ricevute[\s\S]*<\/h1>/);
    assert.match(html, /<svg/);
  });

  it('pulsante "?" con etichetta Guida della pagina, e i controlli passati', () => {
    assert.match(html, /<button[^>]*aria-label="Guida della pagina"/);
    assert.match(html, /<span>controlli<\/span>/);
  });
});

const decoded = (html: string): string =>
  html.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

describe('GuidePanel', () => {
  it('Eventi: "Cosa puoi fare qui", 5 righe, due con un pulsante', () => {
    const html = renderToStaticMarkup(
      <GuidePanel open sectionId="eventi" view="events" onClose={noop} onOpenFullManual={noop} onRunIntent={noop} />,
    );
    assert.match(html, />Cosa puoi fare qui</);
    assert.equal((html.match(/<li/g) ?? []).length, 5);
    const rowButtons = buttons(html).filter((b) => /Crea un nuovo evento|Aggiungi un iscritto/.test(text(b)));
    assert.equal(rowButtons.length, 2);
    assert.ok(!decoded(html).includes(getPageGuide('events').overview.slice(0, 40)));
  });

  it('una pagina non ancora convertita mostra la guida di oggi', () => {
    const html = renderToStaticMarkup(
      <GuidePanel
        open
        sectionId="importa-esporta"
        view="backup"
        onClose={noop}
        onOpenFullManual={noop}
        onRunIntent={noop}
      />,
    );
    assert.doesNotMatch(html, /Cosa puoi fare qui/);
    assert.ok(decoded(html).includes(getPageGuide('backup').title));
  });
});

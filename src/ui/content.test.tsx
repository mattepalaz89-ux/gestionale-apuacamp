import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { Inbox } from 'lucide-react';
import { Field } from './Field';
import { Card } from './Card';
import { StatusBadge } from './StatusBadge';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Skeleton } from './Skeleton';
import { Button } from './Button';

// Redesign tappa 1b — Componenti comuni di contenuto e di stato.

const attr = (html: string, tag: string, name: string): string | undefined =>
  new RegExp(`<${tag}[^>]*\\s${name}="([^"]*)"`).exec(html)?.[1];

describe('Field', () => {
  it('con errore e suggerimento: aria-invalid, aria-describedby con entrambi, etichetta collegata', () => {
    const html = renderToStaticMarkup(
      <Field label="Importo" hint="In euro" error="Importo mancante">
        {(control) => <input {...control} />}
      </Field>,
    );
    const id = attr(html, 'input', 'id');
    assert.ok(id);
    assert.equal(attr(html, 'label', 'for'), id);
    assert.equal(attr(html, 'input', 'aria-invalid'), 'true');
    const describedBy = attr(html, 'input', 'aria-describedby')?.split(' ') ?? [];
    assert.deepEqual(describedBy.sort(), [`${id}-error`, `${id}-hint`].sort());
    assert.match(html, new RegExp(`id="${id}-hint"[^>]*>In euro<`));
    assert.match(html, /Importo mancante/);
    assert.match(html, /text-danger/);
  });

  it('senza errore: niente aria-invalid; obbligatorio nell\'etichetta e sul controllo', () => {
    const html = renderToStaticMarkup(
      <Field label="Nome" required>
        {(control) => <input {...control} />}
      </Field>,
    );
    assert.equal(attr(html, 'input', 'aria-invalid'), undefined);
    assert.equal(attr(html, 'input', 'aria-describedby'), undefined);
    assert.match(html, /<label[^>]*>[^]*\(obbligatorio\)[^]*<\/label>/);
    assert.match(html, /<input[^>]*required=""/);
  });
});

describe('Field con id fisso', () => {
  it("usa l'id dato (gli id di oggi restano sui campi) e lo collega all'etichetta", () => {
    const html = renderToStaticMarkup(
      <Field id="input-x" label="Importo" hint="In euro">
        {(control) => <input {...control} />}
      </Field>,
    );
    assert.equal(attr(html, 'input', 'id'), 'input-x');
    assert.equal(attr(html, 'label', 'for'), 'input-x');
    assert.equal(attr(html, 'input', 'aria-describedby'), 'input-x-hint');
  });
});

describe('Card', () => {
  it('titolo, azioni e contenuto', () => {
    const html = renderToStaticMarkup(
      <Card title="Saldo" actions={<Button>Apri</Button>}>
        <p>1.000 €</p>
      </Card>,
    );
    assert.match(html, /^<section/);
    assert.match(html, /rounded-card/);
    assert.match(html, /Saldo/);
    assert.match(html, /Apri/);
    assert.match(html, /1.000 €/);
  });
});

describe('StatusBadge', () => {
  it('success: icona e testo visibili, colori semantici', () => {
    const html = renderToStaticMarkup(<StatusBadge tone="success">Pagata</StatusBadge>);
    assert.match(html, /<svg/);
    assert.match(html, /Pagata/);
    assert.match(html, /bg-success-soft/);
    assert.match(html, /text-success/);
  });

  it('neutral: senza icona', () => {
    const html = renderToStaticMarkup(<StatusBadge tone="neutral">Bozza</StatusBadge>);
    assert.doesNotMatch(html, /<svg/);
    assert.match(html, /Bozza/);
  });
});

describe('EmptyState', () => {
  it('titolo, descrizione e azione', () => {
    const html = renderToStaticMarkup(
      <EmptyState icon={Inbox} title="Nessun evento" description="Crea il primo evento." action={<Button>Nuovo evento</Button>} />,
    );
    assert.match(html, /Nessun evento/);
    assert.match(html, /Crea il primo evento\./);
    assert.match(html, /Nuovo evento/);
  });
});

describe('ErrorState', () => {
  it('con onRetry: role alert e pulsante Riprova', () => {
    const html = renderToStaticMarkup(<ErrorState title="Errore" description="Drive non risponde." onRetry={() => {}} />);
    assert.match(html, /role="alert"/);
    assert.match(html, /<button[^>]*>[^]*Riprova<\/button>/);
  });

  it('senza onRetry: nessun pulsante', () => {
    const html = renderToStaticMarkup(<ErrorState title="Errore" description="Drive non risponde." />);
    assert.doesNotMatch(html, /<button/);
  });
});

describe('Skeleton', () => {
  it('lines={2}: due barre nascoste e etichetta di caricamento', () => {
    const html = renderToStaticMarkup(<Skeleton lines={2} />);
    assert.match(html, /role="status"/);
    assert.match(html, /aria-label="Caricamento…"/);
    assert.equal(html.match(/animate-pulse/g)?.length, 2);
    assert.equal(html.match(/aria-hidden="true"/g)?.length, 2);
  });

  it('predefinito: tre barre', () => {
    assert.equal(renderToStaticMarkup(<Skeleton />).match(/animate-pulse/g)?.length, 3);
  });
});

describe('SidePanel', () => {
  it('pannello normale stretto; "wide" per le finestre con il documento accanto (pacchetto D-7)', async () => {
    const { SidePanel } = await import('./SidePanel');
    const normal = renderToStaticMarkup(
      <SidePanel open title="Prova" onClose={() => {}}>
        x
      </SidePanel>,
    );
    const wide = renderToStaticMarkup(
      <SidePanel open title="Prova" size="wide" onClose={() => {}}>
        x
      </SidePanel>,
    );
    assert.match(normal, /sm:max-w-md/);
    assert.doesNotMatch(wide, /sm:max-w-md/);
    assert.match(wide, /lg:max-w-6xl/);
  });
});

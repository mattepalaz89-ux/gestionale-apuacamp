import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GrantItem } from '../types';
import { ToastProvider } from '../ui/Toast';
import { GrantDetail, GrantFormPanel } from './GrantForms';
import { GrantsList } from './GrantsList';
import { GrantsSection } from './GrantsSection';
import { emptyGrantForm } from './grantsPage';

// Redesign tappa 2b-11 — pagina Bandi.

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;| /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const now = new Date(2027, 4, 22);
const grant = (over: Partial<GrantItem> = {}): GrantItem => ({
  id: 'g1',
  title: 'Sport di tutti 2027',
  promoter: 'Sport e Salute',
  submissionDeadline: '2027-05-31',
  reportingDeadline: '2027-12-15',
  status: 'in_preparazione',
  requestedAmount: 5000,
  approvedAmount: 0,
  keyCharacteristics: 'Spese per istruttori e attrezzature',
  usefulContacts: 'Ufficio bandi 06 1234567',
  portalUrl: 'https://bandi.example.org',
  documents: [],
  notes: '',
  ...over,
});

describe('elenco dei bandi', () => {
  it('riga: titolo, stato, ente, scadenze come 31/05/2027 con i giorni mancanti, importi', () => {
    const html = renderToStaticMarkup(
      <GrantsList grants={[grant()]} allCount={1} status="ALL" onStatus={noop} now={now} onOpen={noop} />,
    );
    const s = text(html);
    assert.match(s, /Sport di tutti 2027/);
    assert.match(s, /In preparazione/);
    assert.match(s, /Sport e Salute/);
    assert.match(s, /Domanda entro il 31\/05\/2027 · tra 9 giorni/);
    assert.match(s, /Rendiconto entro il 15\/12\/2027/);
    assert.match(s, /Richiesti 5\.?000,00/);
    assert.doesNotMatch(s, /approvati/);
    assert.match(html, /aria-label="Apri la scheda di Sport di tutti 2027"/);
    // Domanda entro 14 giorni: evidenziata solo quella data, non il rendiconto lontano.
    assert.match(html, /class="font-medium text-warning">Domanda entro il 31\/05\/2027/);
    assert.doesNotMatch(html, /text-warning">Rendiconto/);
  });

  it('filtro: «Tutti i bandi (N)» e tutti i 7 stati, compreso «Non ammesso»', () => {
    const s = text(
      renderToStaticMarkup(
        <GrantsList grants={[]} allCount={3} status="non_ammesso" onStatus={noop} now={now} onOpen={noop} />,
      ),
    );
    assert.match(s, /Tutti i bandi \(3\)/);
    for (const label of ['In valutazione', 'Domanda presentata', 'Chiuso e rendicontato', 'Non ammesso']) {
      assert.ok(s.includes(label), label);
    }
    assert.match(s, /Nessun bando con questo stato/);
  });

  it('senza bandi: invito a crearne uno', () => {
    const s = text(
      renderToStaticMarkup(
        <GrantsList grants={[]} allCount={0} status="ALL" onStatus={noop} now={now} onOpen={noop} />,
      ),
    );
    assert.match(s, /Nessun bando/);
    assert.match(s, /Nuovo bando/);
  });
});

describe('scheda del bando', () => {
  const handlers = {
    onEdit: noop,
    onSaveSummary: noop,
    onDelete: noop,
    onAddDocument: noop,
    onUploadDocument: noop,
    onRemoveDocument: noop,
    onUndoRemove: noop,
  };

  it('dati, portale, documenti con «Apri su Drive» e «Togli», cartella di Drive, elimina', () => {
    const html = renderToStaticMarkup(
      <GrantDetail
        grant={grant({
          approvedAmount: 4000,
          documents: [
            {
              id: 'd1',
              name: 'Avviso.pdf',
              category: 'bando_avviso',
              uploadedAt: '2027-05-02',
              notes: 'Archiviato su Google Drive',
              driveFileId: 'f1',
              driveFileUrl: 'https://drive.example/f1',
            },
            { id: 'd2', name: 'Statuto', category: 'allegato_tecnico', uploadedAt: '2027-05-03', notes: '' },
          ],
        })}
        now={now}
        busy={false}
        folder="Gestionale ASD / 05_Bandi_e_Progetti"
        notice={null}
        h={handlers}
      />,
    );
    const s = text(html);
    assert.match(s, /Approvati|Importo approvato/);
    assert.match(s, /4\.?000,00/);
    assert.match(s, /Spese per istruttori e attrezzature/);
    assert.match(s, /Ufficio bandi 06 1234567/);
    assert.match(html, /href="https:\/\/bandi\.example\.org"/);
    assert.match(s, /Documenti \(2\)/);
    assert.match(s, /Avvis\w+ o testo del bando · 02\/05\/2027 · Archiviato su Google Drive/);
    assert.match(html, /aria-label="Apri Avviso\.pdf su Drive"/);
    assert.equal((html.match(/aria-label="Apri Statuto su Drive"/g) || []).length, 0);
    assert.match(html, /aria-label="Togli Statuto dalla scheda"/);
    assert.match(s, /Gestionale ASD \/ 05_Bandi_e_Progetti/);
    assert.match(html, /id="btn-grant-delete"/);
    assert.match(html, /data-testid="grant-file-input"/);
  });

  it('senza documenti né date: «Nessun documento» e «Non indicato»', () => {
    const s = text(
      renderToStaticMarkup(
        <GrantDetail
          grant={grant({ submissionDeadline: '', reportingDeadline: '', portalUrl: '' })}
          now={now}
          busy={false}
          folder="x"
          notice={null}
          h={handlers}
        />,
      ),
    );
    assert.match(s, /Nessun documento/);
    assert.match(s, /Non indicato/);
    assert.doesNotMatch(s, /Apri il portale del bando/);
  });
});

describe('avvisi nella scheda (il pannello è modale: i pulsanti del messaggio in basso non si raggiungono)', () => {
  const h = {
    onEdit: noop,
    onSaveSummary: noop,
    onDelete: noop,
    onAddDocument: noop,
    onUploadDocument: noop,
    onRemoveDocument: noop,
    onUndoRemove: noop,
  };
  it('documento tolto: messaggio e «Annulla» dentro la scheda', () => {
    const html = renderToStaticMarkup(
      <GrantDetail
        grant={grant()}
        now={now}
        busy={false}
        folder="x"
        notice={{ kind: 'removed', name: 'Avviso.pdf' }}
        h={h}
      />,
    );
    assert.match(text(html), /Documento «Avviso\.pdf» tolto Annulla/);
    assert.match(html, /id="btn-grant-doc-undo"/);
  });
  it('scheda salvata su Drive: link per aprirla dentro la scheda', () => {
    const html = renderToStaticMarkup(
      <GrantDetail
        grant={grant()}
        now={now}
        busy={false}
        folder="x"
        notice={{ kind: 'summary', url: 'https://drive.example/file9' }}
        h={h}
      />,
    );
    assert.match(text(html), /Scheda del bando salvata su Drive Apri la scheda su Drive/);
    assert.match(html, /href="https:\/\/drive\.example\/file9"/);
  });
});

describe('modulo del bando', () => {
  it('valori proposti di prima: 31/05, 15/12, 5000, 0, in preparazione', () => {
    const html = renderToStaticMarkup(<GrantFormPanel initial={emptyGrantForm(now)} onSubmit={noop} onCancel={noop} />);
    assert.match(html, /id="input-grant-submission"[^>]*value="2027-05-31"/);
    assert.match(html, /id="input-grant-reporting"[^>]*value="2027-12-15"/);
    assert.match(html, /id="input-grant-requested"[^>]*value="5000"/);
    assert.match(html, /id="input-grant-approved"[^>]*value="0"/);
    assert.match(html, /<option value="in_preparazione" selected="">/);
    assert.match(text(html), /Salva il bando/);
  });
});

describe('pagina', () => {
  it('riepilogo, «Nuovo bando», menu, elenco', () => {
    const html = renderToStaticMarkup(
      <ToastProvider>
        <GrantsSection
          grants={[
            grant(),
            grant({ id: 'g2', title: 'Comune 2026', status: 'chiuso_rendicontato', approvedAmount: 1500 }),
          ]}
          googleUserEmail={null}
          onAddGrant={noop}
          onUpdateGrant={noop}
          onDeleteGrant={noop}
          onRestoreGrant={noop}
          now={now}
        />
      </ToastProvider>,
    );
    const s = text(html);
    assert.match(s, /2 bandi · 1 attivo · Richiesti 10\.?000,00 € · Approvati 1\.?500,00 € · 0 documenti/);
    assert.match(html, /id="btn-grants-new"/);
    assert.match(html, /data-testid="grants-header"/);
    assert.match(html, /data-testid="grant-row-g1"/);
    assert.match(html, /data-testid="grant-row-g2"/);
  });
});

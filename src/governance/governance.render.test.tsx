import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AssemblyMeeting, AssociationRole } from '../types';
import { AssembliesList, DriveDocsList, RolesList } from './GovernanceLists';
import { AssemblyFormPanel, RoleFormPanel } from './GovernanceForms';
import { emptyAssemblyForm, emptyRoleForm } from './governancePage';

// Redesign tappa 2b-10 — pagina Assemblee e cariche.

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
const now = new Date(2027, 2, 1);
const role = (over: Partial<AssociationRole> = {}): AssociationRole => ({
  id: 'r1',
  roleTitle: 'Presidente',
  category: 'consiglio_direttivo',
  personName: 'Anna Bianchi',
  phone: '333 1234567',
  email: 'anna@example.org',
  appointmentDate: '2026-01-10',
  expiryDate: '2029-01-10',
  notes: 'Eletta in assemblea',
  ...over,
});
const asm = (over: Partial<AssemblyMeeting> = {}): AssemblyMeeting => ({
  id: 'a1',
  fiscalYear: 2026,
  title: 'Assemblea di bilancio 2026',
  type: 'ordinaria_rendiconto',
  scheduledDate: '2027-04-15',
  approvalDeadline: '2027-04-30',
  status: 'convocata',
  minutesSummary: 'Approvazione del rendiconto',
  ...over,
});

describe('cariche', () => {
  it('riga: carica, stato, persona e contatti, date come 15/05/2027, ambito, note, menu', () => {
    const html = renderToStaticMarkup(
      <RolesList
        roles={[
          role(),
          role({
            id: 'r2',
            roleTitle: 'Responsabile tutela minori',
            category: 'tutela_minori_safeguarding',
            expiryDate: '2027-03-20',
          }),
        ]}
        now={now}
        onEdit={noop}
        onDelete={noop}
      />,
    );
    const s = text(html);
    assert.match(
      s,
      /Presidente In carica Anna Bianchi · 333 1234567 · anna@example\.org Nomina 10\/01\/2026 · scade il 10\/01\/2029 · Consiglio Direttivo Eletta in assemblea/,
    );
    assert.match(s, /Responsabile tutela minori Scade tra 19 giorni/);
    assert.match(s, /Tutela minori \(safeguarding\)/);
    assert.match(html, /aria-label="Altre azioni per Presidente"/);
    assert.match(html, /data-testid="role-row-r2"/);
  });

  it('scaduta, da verificare, elenco vuoto', () => {
    const s = text(
      renderToStaticMarkup(
        <RolesList
          roles={[
            role({ expiryDate: '2027-01-01' }),
            role({ id: 'r2', personName: 'Da verificare', roleTitle: 'RSPP' }),
          ]}
          now={now}
          onEdit={noop}
          onDelete={noop}
        />,
      ),
    );
    assert.match(s, /Presidente Scaduta/);
    assert.match(s, /RSPP Da verificare/);
    const empty = text(renderToStaticMarkup(<RolesList roles={[]} now={now} onEdit={noop} onDelete={noop} />));
    assert.match(empty, /Nessuna carica Aggiungi la prima con «Nuova carica»\./);
  });

  it('pannello: campi con etichette e ambiti', () => {
    const html = renderToStaticMarkup(
      <RoleFormPanel initial={emptyRoleForm('2027-03-01')} onSubmit={noop} onCancel={noop} />,
    );
    for (const id of [
      'input-role-title',
      'select-role-category',
      'input-role-person',
      'input-role-phone',
      'input-role-email',
      'input-role-appointment',
      'input-role-expiry',
      'textarea-role-notes',
      'btn-role-save',
    ])
      assert.match(html, new RegExp(`id="${id}"`), id);
    assert.match(html, /value="2028-03-01"/);
    assert.match(text(html), /Sicurezza e primo soccorso \(RSPP\)/);
  });
});

describe('assemblee', () => {
  it('riga: esercizio, stato, titolo, tipo, date come 15/05/2027, sintesi, campo Stato, verbale', () => {
    const html = renderToStaticMarkup(
      <AssembliesList
        assemblies={[asm({ driveFileUrl: 'https://drive.example/f1', driveFileName: 'Verbale_2026.txt' })]}
        busy={false}
        onStatus={noop}
        onSaveMinutes={noop}
        onUploadMinutes={noop}
      />,
    );
    const s = text(html);
    assert.match(
      s,
      /Esercizio 2026 Convocata Assemblea di bilancio 2026 Assemblea ordinaria \(rendiconto\) · Assemblea il 15\/04\/2027 · approvare entro il 30\/04\/2027 Approvazione del rendiconto Verbale su Drive: Verbale_2026\.txt/,
    );
    assert.match(html, /<label for="select-asm-status-a1"[^>]*>Stato<\/label>/);
    assert.match(html, /<option value="convocata" selected="">Convocata<\/option>/);
    assert.match(html, /id="btn-asm-minutes-a1"/);
    assert.match(html, /aria-label="Altre azioni per Assemblea di bilancio 2026"/);
  });

  it('pannello: esercizio, tipo, titolo e date proposte', () => {
    const html = renderToStaticMarkup(
      <AssemblyFormPanel initial={emptyAssemblyForm(2026)} onSubmit={noop} onCancel={noop} />,
    );
    assert.match(html, /id="input-asm-year"[^>]*value="2026"/);
    assert.match(html, /value="2027-04-15"/);
    assert.match(html, /value="2027-04-30"/);
    assert.match(text(html), /Assemblea straordinaria/);
  });
});

describe('documenti su Drive', () => {
  it('elenco con data, Apri ed Elimina da Drive; elenco vuoto', () => {
    const html = renderToStaticMarkup(
      <DriveDocsList
        files={[
          {
            id: 'f1',
            name: 'Verbale.pdf',
            mimeType: 'application/pdf',
            webViewLink: 'https://drive.example/f1',
            modifiedTime: '2027-02-03T10:00:00Z',
          },
        ]}
        folder="Gestionale ASD / Verbali"
        busy={false}
        onDelete={noop}
      />,
    );
    const s = text(html);
    assert.match(s, /Documenti su Drive \(1\)/);
    assert.match(s, /Verbale\.pdf 03\/02\/2027 Apri Elimina da Drive/);
    assert.match(html, /aria-label="Elimina Verbale\.pdf da Drive"/);
    const empty = text(renderToStaticMarkup(<DriveDocsList files={[]} folder="X" busy={false} onDelete={noop} />));
    assert.match(empty, /Nessun documento nella cartella/);
  });
});

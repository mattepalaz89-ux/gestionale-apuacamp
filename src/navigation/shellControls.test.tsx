import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { HeaderControls, type HeaderControlsProps } from './HeaderControls';
import { AccountBox } from './AccountBox';

// Redesign tappa 2a — Controlli dell'intestazione e riquadro account: stessi id di oggi.

const noop = () => {};

const base: HeaderControlsProps = {
  activeYear: 2026,
  yearOptions: [2025, 2026, 2027, 2028],
  onChangeActiveYear: noop,
  onOpenYearArchive: noop,
  yearPickerOpen: false,
  onYearPickerOpenChange: noop,
  googleUserEmail: null,
  driveSyncState: 'idle',
  lastDriveSavedAt: null,
  onOpenDriveSettings: noop,
  localFileName: null,
  lastLocalSavedAt: null,
  onConnectLocalFile: noop,
  onSaveLocalFile: noop,
  canUndo: true,
  lastUndoLabel: 'Nuovo socio',
  onUndo: noop,
  canRedo: false,
  onRedo: noop,
};

const tag = (html: string, id: string): string => new RegExp(`<button[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? '';

describe('HeaderControls', () => {
  it('menu dell\'anno, file locale, annulla e ripeti con gli id di oggi', () => {
    const html = renderToStaticMarkup(<HeaderControls {...base} />);
    for (const id of [
      'btn-header-year-picker',
      'btn-header-connect-local-file',
      'btn-header-save-local-file',
      'btn-header-undo',
      'btn-header-redo',
    ]) {
      assert.ok(tag(html, id), id);
    }
    assert.match(tag(html, 'btn-header-year-picker'), /aria-expanded="false"/);
    assert.match(tag(html, 'btn-header-undo'), /title="Annulla ultima operazione: Nuovo socio \(Ctrl\+Z\)"/);
    assert.match(tag(html, 'btn-header-redo'), /disabled=""/);
  });

  it('menu dell\'anno chiuso: nessuna voce; aperto: una voce per anno e "Anno e archivio"', () => {
    const closed = renderToStaticMarkup(<HeaderControls {...base} />);
    assert.ok(!closed.includes('btn-header-select-year-'));
    const open = renderToStaticMarkup(<HeaderControls {...base} yearPickerOpen />);
    for (const yr of base.yearOptions) assert.ok(tag(open, `btn-header-select-year-${yr}`), String(yr));
    assert.match(tag(open, 'btn-header-select-year-2026'), /aria-pressed="true"/);
    assert.match(tag(open, 'btn-header-year-picker'), /aria-expanded="true"/);
    assert.ok(open.includes('Anno e archivio'));
  });

  it('niente da annullare: btn-header-undo disattivato', () => {
    const html = renderToStaticMarkup(<HeaderControls {...base} canUndo={false} lastUndoLabel={null} />);
    assert.match(tag(html, 'btn-header-undo'), /disabled=""/);
    assert.match(tag(html, 'btn-header-undo'), /title="Nessuna operazione recente da annullare"/);
  });

  it('stato del salvataggio su Drive', () => {
    const connected = { ...base, googleUserEmail: 'segreteria@example.org' };
    assert.ok(renderToStaticMarkup(<HeaderControls {...connected} lastDriveSavedAt="10:42" />).includes('Drive Live (10:42)'));
    assert.ok(renderToStaticMarkup(<HeaderControls {...connected} driveSyncState="saving" />).includes('Salvataggio Drive'));
    assert.ok(renderToStaticMarkup(<HeaderControls {...connected} driveSyncState="error" />).includes('Errore Sync Drive'));
    assert.ok(renderToStaticMarkup(<HeaderControls {...base} />).includes('Drive Live'));
  });
});

describe('AccountBox', () => {
  it('senza accesso: pulsante Connetti Google', () => {
    const html = renderToStaticMarkup(
      <AccountBox googleUserEmail={null} driveSyncState="idle" lastDriveSavedAt={null} onGoogleSignIn={noop} />,
    );
    assert.ok(tag(html, 'btn-sidebar-google-login'));
    assert.ok(html.includes('Connetti Google (Drive + Mail)'));
    assert.ok(!html.includes('btn-sidebar-google-logout'));
  });

  it('con accesso: email, Disconnetti, Permessi, Sincronizza', () => {
    const html = renderToStaticMarkup(
      <AccountBox
        googleUserEmail="segreteria@example.org"
        driveSyncState="saved"
        lastDriveSavedAt="10:42"
        onGoogleSignIn={noop}
        onGoogleLogout={noop}
        onReloadFromDrive={noop}
      />,
    );
    assert.ok(html.includes('segreteria@example.org'));
    assert.match(tag(html, 'btn-sidebar-google-logout'), /aria-label="Disconnetti account Google"/);
    assert.ok(tag(html, 'btn-sidebar-gmail-permissions'));
    assert.ok(html.includes('Permessi Gmail e Drive'));
    assert.ok(html.includes('Sincronizza Drive'));
    assert.ok(!html.includes('btn-sidebar-google-login'));
  });
});

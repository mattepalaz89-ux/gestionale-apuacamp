// Test di non-regressione per l'incidente di dicembre 2026 (database su Drive svuotato
// accedendo da due dispositivi). Ogni test riproduce una situazione reale e verifica
// che i dati su Google Drive restino intatti.
//
// SE UN TEST FALLISCE: la modifica appena fatta può far perdere dati. Non disattivare il test:
// correggi la modifica. Se è cambiata solo un'etichetta dell'interfaccia, aggiorna e2e/helpers.ts.
import { expect, test } from '@playwright/test';
import {
  SEED_MEMBERS,
  USER_EMAIL,
  conflictUseDriveButton,
  driveMembers,
  driveOps,
  driveProfileName,
  editAssociationName,
  expectDriveIntact,
  fillWizardName,
  login,
  loginButton,
  membersShownInApp,
  openApp,
  saves,
  seedLocalCopy,
  waitDriveLoaded,
} from './helpers';

test.describe('Accesso e caricamento da Google Drive', () => {
  test('accesso con connessione lenta: nessun salvataggio sovrascrive Drive prima del caricamento', async ({ page }) => {
    await openApp(page, 'delay=3000');
    await login(page);
    await waitDriveLoaded(page);
    await page.waitForTimeout(3000); // oltre l'attesa di 2 s del salvataggio automatico
    await expectDriveIntact(page);
    expect(await saves(page), 'salvataggi non richiesti dopo il solo accesso').toEqual([]);
  });

  test('durante il caricamento la schermata è bloccata e non si possono fare modifiche', async ({ page }) => {
    await openApp(page, 'delay=4000');
    await login(page);
    const overlay = page.locator('#drive-loading-overlay');
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText('Sto caricando i dati da Google Drive');
    // La voce "Soci" esiste (con o senza numero) ma l'overlay ne impedisce il clic.
    const membersItem = page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('button', { name: /^Soci( \d+)?$/ });
    await expect(membersItem).toHaveCount(1);
    await expect(membersItem.click({ timeout: 1500 })).rejects.toThrow();
    await waitDriveLoaded(page);
    await expectDriveIntact(page);
  });

  test('caricamento fallito: avviso con "Riprova", nessuna scrittura, poi i dati arrivano', async ({ page }) => {
    await openApp(page, 'failLoad=1');
    await login(page);
    const overlay = page.locator('#drive-loading-overlay');
    await expect(overlay).toContainText('Non riesco a caricare i dati da Google Drive');
    await page.waitForTimeout(3000);
    expect(await saves(page)).toEqual([]);
    await overlay.getByRole('button', { name: 'Riprova', exact: true }).click();
    await waitDriveLoaded(page);
    await expectDriveIntact(page);
  });

  test('caricamento fallito: "Disconnetti" riporta alla schermata di accesso', async ({ page }) => {
    await openApp(page, 'failLoad=1');
    await login(page);
    const overlay = page.locator('#drive-loading-overlay');
    await expect(overlay).toContainText('Non riesco a caricare i dati da Google Drive');
    await overlay.getByRole('button', { name: 'Disconnetti', exact: true }).click();
    await expect(overlay).toBeHidden();
    await expect(loginButton(page)).toBeVisible();
    await expectDriveIntact(page);
  });
});

test.describe('Salvataggio delle modifiche', () => {
  test('una modifica dopo il caricamento viene salvata su Drive senza perdere soci', async ({ page }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await editAssociationName(page, 'ASD Prova Salvataggio');
    await expect.poll(() => driveProfileName(page), { timeout: 15_000 }).toBe('ASD Prova Salvataggio');
    await expectDriveIntact(page);
    const [first] = await saves(page);
    expect(first.expectedVersion, 'il salvataggio deve indicare la versione attesa (protezione da sovrascritture)').toBeTruthy();
  });

  test('sessione Google scaduta durante il salvataggio: dopo la riconnessione la modifica arriva su Drive', async ({ page }) => {
    await openApp(page, 'authFailSave=1');
    await login(page);
    await waitDriveLoaded(page);
    await editAssociationName(page, 'ASD Dopo Riconnessione');
    await expect(page.getByText("Google ha chiuso l'accesso")).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Accedi di nuovo', exact: true }).click();
    await expect.poll(() => driveProfileName(page), { timeout: 15_000 }).toBe('ASD Dopo Riconnessione');
    await expectDriveIntact(page);
  });
});

test.describe('Salvataggi ravvicinati', () => {
  test('una modifica fatta mentre un salvataggio è in corso non blocca i salvataggi successivi', async ({ page }) => {
    // Difetto trovato a dicembre 2026: dopo una modifica durante un salvataggio, la coda si bloccava
    // in silenzio e nessuna modifica successiva arrivava più su Drive fino al ricaricamento.
    await openApp(page, 'saveDelay=700');
    await login(page);
    await waitDriveLoaded(page);
    await page.getByRole('button', { name: /^Soci \d+$/ }).click();
    const unpaidOnDrive = () =>
      page.evaluate(() => JSON.parse((window as any).__drive.content).members.filter((m: any) => !m.isPaid).length);
    const paidToggle = () => page.getByRole('button', { name: /Pagata|Da pagare/ }).first();

    await paidToggle().click(); // 1ª modifica: quota "da pagare"
    await expect.poll(() => driveOps(page), { timeout: 10_000, intervals: [50] }).toContain('save-start');
    await paidToggle().click(); // 2ª modifica mentre il salvataggio è in corso: di nuovo "pagata"
    await expect.poll(() => saves(page).then((l) => l.length), { timeout: 10_000 }).toBe(2);
    expect(await unpaidOnDrive()).toBe(0);
    await page.waitForTimeout(2500); // il timer della 2ª modifica scatta quando è già stata salvata

    await paidToggle().click(); // 3ª modifica: deve arrivare su Drive
    await expect.poll(unpaidOnDrive, { timeout: 10_000 }).toBe(1);
    await expectDriveIntact(page);
  });
});

test.describe('Secondo dispositivo con una copia locale vecchia', () => {
  test('copia locale vecchia senza modifiche: si usano i dati di Drive, nessun conflitto, nessuna scrittura', async ({ page }) => {
    await openApp(page);
    await seedLocalCopy(page, 'snapshot:local', { members: 5, version: 1, updatedAt: '', updatedBy: 'local' });
    await login(page);
    await waitDriveLoaded(page);
    await page.waitForTimeout(3000);
    await expect(conflictUseDriveButton(page)).toBeHidden();
    expect(await saves(page)).toEqual([]);
    await expectDriveIntact(page);
  });

  test('modifica fatta prima dell\'accesso: messa in backup, NON unita a Drive', async ({ page }) => {
    await openApp(page);
    await seedLocalCopy(page, 'snapshot:local', { members: 5, version: 1, updatedAt: '', updatedBy: 'local' });
    await editAssociationName(page, 'Modifica fatta prima del login');
    await login(page);
    await waitDriveLoaded(page);
    await expect(page.getByText(/non sono stati uniti/)).toBeVisible();
    await expect.poll(() => driveOps(page)).toContain('BACKUP:pre-login-local:5');
    await page.waitForTimeout(3000);
    await expect(conflictUseDriveButton(page)).toBeHidden();
    await expectDriveIntact(page);
  });

  test('conflitto rischioso: "Tieni i dati di questo computer" bloccato finché non si scrive SOVRASCRIVI', async ({ page }) => {
    await openApp(page);
    await seedLocalCopy(page, 'snapshot:' + USER_EMAIL, {
      members: 3,
      version: 130,
      updatedAt: '2026-11-01T10:00:00.000Z',
      updatedBy: USER_EMAIL,
      lastSynced: 100,
    });
    await login(page);
    await expect(conflictUseDriveButton(page)).toBeVisible({ timeout: 15_000 });
    const keepLocal = page.getByRole('button', { name: 'Tieni i dati di questo computer' });
    await expect(page.locator('#conflict-overwrite-warning')).toBeVisible();
    await expect(keepLocal).toBeDisabled();
    await page.getByLabel('Conferma sovrascrittura').fill('sovrascrivi');
    await expect(keepLocal).toBeEnabled();
    await conflictUseDriveButton(page).click();
    await expect.poll(() => membersShownInApp(page)).toBe(SEED_MEMBERS);
    await page.waitForTimeout(3000);
    await expectDriveIntact(page);
  });
});

test.describe('Nuova associazione (nessun database su Drive)', () => {
  test('primo accesso: si apre la configurazione e il database viene creato', async ({ page }) => {
    await openApp(page, 'noDb=1');
    await login(page);
    await expect(page.getByRole('dialog', { name: 'Configurazione guidata' })).toBeVisible({ timeout: 15_000 });
    await fillWizardName(page, 'ASD Nuova');
    await expect.poll(() => driveProfileName(page), { timeout: 15_000 }).toBe('ASD Nuova');
    expect(await driveMembers(page)).toBe(0);
  });

  test('dati inseriti prima dell\'accesso su un Drive vuoto: diventano il database', async ({ page }) => {
    await openApp(page, 'noDb=1');
    await seedLocalCopy(page, 'snapshot:local', { members: 5, version: 1, updatedAt: '', updatedBy: 'local' });
    await editAssociationName(page, 'Prima configurazione');
    await login(page);
    await expect.poll(() => driveMembers(page), { timeout: 15_000 }).toBe(5);
    expect(await driveProfileName(page)).toBe('Prima configurazione');
  });
});

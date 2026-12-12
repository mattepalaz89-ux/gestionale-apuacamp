// Redesign tappa 2b-5a — pagina Soci: testata con il menu "Altro", pannello Modulo Google, filtri, elenco
// (tabella su computer, lista su telefono), stati che si cambiano con un clic, 50 soci alla volta (finto Google Drive).
// Tappa 2b-5b — scheda del socio nel pannello laterale, "Chiama" e "Scrivi", elimina con Annulla.
// Tappa 2b-5c — "Nuovo socio" e "Modifica" nel pannello laterale, con i controlli in chiaro.
// Tappa 2b-5d — vista Rinnovi nel nuovo stile e "Rinnova tessera" nel pannello laterale.
// SE UN TEST FALLISCE: un comando, un filtro o un salvataggio della pagina Soci non funziona più come prima.
// Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const LONG_NAME = 'Maria Antonietta Benedetta Caterina Domitilla Elisabetta Rossi';

const header = (p: Page) => p.getByTestId('members-header');
const registry = (p: Page) => p.getByTestId('members-registry');
const renewals = (p: Page) => p.getByTestId('members-renewals');
const pageTitle = (p: Page, title: string) => p.getByRole('heading', { level: 1, name: title, exact: true });
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const memberPanel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const newMemberPanel = (p: Page) => p.getByRole('dialog', { name: 'Nuovo socio', exact: true });
/** I soci salvati sul finto Drive. */
const driveMembers = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content).members as any[]);
const driveTransactions = (p: Page) =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).transactions as any[]);
/** Id dei soci sul finto Drive. */
const driveMemberIds = (p: Page) =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).members.map((m: any) => m.id) as string[]);
const driveTx = (p: Page, id: string) =>
  p.evaluate((tid) => JSON.parse((window as any).__drive.content).transactions.find((t: any) => t.id === tid), id);
/** Il socio salvato sul finto Drive. */
const driveMember = (p: Page, id: string) =>
  p.evaluate((mid) => JSON.parse((window as any).__drive.content).members.find((m: any) => m.id === mid), id);

/** Tre soci riconoscibili al posto dei primi tre dell'anagrafica di prova (250 in tutto). */
async function startOnMembers(page: Page, extra?: (db: any) => void) {
  await openApp(page);
  await setDriveDb(page, (db) => {
    db.members[0] = {
      ...db.members[0],
      childName: 'Anna Rossi',
      childFiscalCode: 'RSSNNA16A41F023X',
      parentName: 'Paola Rossi',
      allergies: 'Arachidi',
      isPaid: false,
      signedFormEmailSent: false,
      signedFormSentAt: '',
      formSignedAndArchived: false,
    };
    db.members[1] = {
      ...db.members[1],
      childName: 'Bruno Adulto',
      isMinor: false,
      voucherBalance: 15,
      photoConsent: false,
    };
    db.members[2] = {
      ...db.members[2],
      childName: 'Maria Antonietta Benedetta Caterina Domitilla Elisabetta Rossi',
      parentEmail: 'indirizzo.email.lunghissimo.del.genitore.per.la.prova@example.com',
    };
  });
  // setDriveDb manda la funzione al browser come testo: i dati in più arrivano con una seconda chiamata.
  if (extra) await setDriveDb(page, extra);
  await login(page);
  await waitDriveLoaded(page);
  await nav(page)
    .getByRole('button', { name: /^Soci \d+$/ })
    .click();
  await expect(pageTitle(page, 'Soci')).toBeVisible();
  await expect(registry(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Soci (computer)', () => {
  test('testata: "Nuovo socio" apre la finestra, il menu "Altro" ha i comandi del vecchio cassetto', async ({
    page,
  }) => {
    await startOnMembers(page);
    await expect(page.locator('#btn-members-toggle-import-drawer')).toHaveCount(0);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    const menu = page.getByRole('menu');
    for (const name of [
      'Modulo Google soci…',
      'Importa soci da Excel o CSV',
      'Scarica il modello Excel vuoto',
      'Esporta i soci mostrati in CSV',
      'Modello della tessera digitale',
      "Svuota l'anagrafica",
    ]) {
      await expect(menu.getByRole('menuitem', { name })).toBeVisible();
    }
    await expect(page.locator('#btn-open-digital-card-designer')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.locator('#btn-members-new-member').click();
    await expect(newMemberPanel(page)).toBeVisible();
  });

  test('filtri: ricerca, stato e "Togli i filtri"', async ({ page }) => {
    await startOnMembers(page);
    await expect(registry(page)).toContainText('250 soci');
    await page.locator('#input-members-search').fill('ROSSI');
    await expect(registry(page)).toContainText('2 di 250 soci');
    await page.locator('#input-members-search').fill('');
    await page.locator('#select-members-status-filter').selectOption({ label: 'Quota da pagare' });
    await expect(registry(page)).toContainText('1 di 250 soci');
    await expect(registry(page).getByRole('button', { name: 'Anna Rossi', exact: true })).toBeVisible();
    await page.locator('#select-members-status-filter').selectOption({ label: 'Senza consenso foto' });
    await expect(registry(page).getByRole('button', { name: 'Bruno Adulto', exact: true })).toBeVisible();
    await registry(page).getByRole('button', { name: 'Togli i filtri' }).first().click();
    await expect(registry(page)).toContainText('250 soci');
  });

  test('riga: quota, mail per la firma e modulo firmato arrivano su Drive; "Copia" copia il codice fiscale', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await startOnMembers(page);
    await registry(page).getByRole('button', { name: 'Da pagare, Anna Rossi' }).click();
    await expect.poll(async () => (await driveMember(page, 'm0')).isPaid, { timeout: 15_000 }).toBe(true);
    await expect(registry(page).getByRole('button', { name: 'Pagata, Anna Rossi' })).toBeVisible();

    await page.locator('#btn-toggle-form-email-m0').click();
    await expect.poll(async () => (await driveMember(page, 'm0')).signedFormEmailSent, { timeout: 15_000 }).toBe(true);
    await expect(page.locator('#btn-toggle-form-email-m0')).toContainText('Mail firma inviata');
    await page.locator('#btn-toggle-form-signed-m0').click();
    await expect
      .poll(async () => (await driveMember(page, 'm0')).formSignedAndArchived, { timeout: 15_000 })
      .toBe(true);

    await registry(page).getByRole('button', { name: 'Copia codice fiscale di Anna Rossi' }).click();
    await expect(toast(page, 'Codice fiscale copiato')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('RSSNNA16A41F023X');
  });

  test('250 soci: 50 alla volta, "Mostra altri"; un filtro riporta il conteggio giusto', async ({ page }) => {
    await startOnMembers(page);
    await expect(registry(page)).toContainText('Ne vedi 50 su 250');
    await expect(page.locator('[id^="btn-member-quick-info-name-"]')).toHaveCount(50);
    await registry(page).getByRole('button', { name: 'Mostra altri 50' }).click();
    await expect(page.locator('[id^="btn-member-quick-info-name-"]')).toHaveCount(100);
    await page.locator('#input-members-search').fill('rossi');
    await expect(page.locator('[id^="btn-member-quick-info-name-"]')).toHaveCount(2);
    await expect(registry(page).getByRole('button', { name: /Mostra altri/ })).toHaveCount(0);
  });

  test('"Rinnovi e Tessera 365" apre la vista dei rinnovi e si torna all\'elenco', async ({ page }) => {
    await startOnMembers(page);
    await page.locator('#btn-members-open-renewals').click();
    await expect(renewals(page).getByRole('heading', { name: 'Rinnovi e Tessera 365' })).toBeVisible();
    await expect(registry(page)).toHaveCount(0);
    await page.getByRole('button', { name: "Torna all'elenco dei soci" }).click();
    await expect(registry(page)).toBeVisible();
  });

  test('"Modulo Google soci…" apre il pannello; "Svuota l\'anagrafica" chiede conferma e Annulla non cambia niente', async ({
    page,
  }) => {
    await startOnMembers(page);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Modulo Google soci…' }).click();
    const panel = page.getByRole('dialog', { name: 'Modulo Google soci' });
    await expect(panel.getByLabel('ID o link del modulo')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Sincronizza le risposte' })).toBeVisible();
    await panel.getByRole('button', { name: 'Chiudi' }).click();
    await expect(panel).toBeHidden();

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: "Svuota l'anagrafica" }).click();
    const confirm = page.getByRole('dialog', { name: "Svuotare l'anagrafica?" });
    await expect(confirm).toContainText('Togli tutti i 250 soci');
    await confirm.getByRole('button', { name: 'Annulla' }).click();
    await expect(confirm).toBeHidden();
    await expect(registry(page)).toContainText('250 soci');
  });

  test('ricerca delle funzioni: "aggiungi socio" e "modulo google" aprono il comando', async ({ page }) => {
    await startOnMembers(page);
    await nav(page)
      .getByRole('button', { name: /^Cassa/ })
      .click();
    await expect(pageTitle(page, 'Cassa')).toBeVisible();
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('aggiungi socio');
    await page.getByRole('option', { name: 'Aggiungi socio Soci' }).click();
    await expect(newMemberPanel(page)).toBeVisible();

    await newMemberPanel(page).getByRole('button', { name: 'Annulla', exact: true }).click();
    await expect(newMemberPanel(page)).toHaveCount(0);
    // Tornando a Soci dal menu la finestra non si riapre (pageRequest).
    await nav(page)
      .getByRole('button', { name: /^Cassa/ })
      .click();
    await nav(page)
      .getByRole('button', { name: /^Soci \d+$/ })
      .click();
    await expect(registry(page)).toBeVisible();
    await expect(newMemberPanel(page)).toHaveCount(0);
    await page.getByRole('combobox', { name: 'Cerca una funzione' }).fill('modulo google');
    await page.getByRole('option', { name: 'Modulo Google soci Soci' }).click();
    await expect(page.getByRole('dialog', { name: 'Modulo Google soci' })).toBeVisible();
  });

  test('accessibilità di testata ed elenco (axe)', async ({ page }) => {
    await startOnMembers(page);
    await expectNoAxeViolations(page, '[data-testid="members-header"]');
    await expectNoAxeViolations(page, '[data-testid="members-registry"]');
  });
});

test.describe('Scheda del socio (computer)', () => {
  test('il nome apre la scheda: dati in quattro parti, copia, stato su Drive, Esc chiude', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await startOnMembers(page);
    await registry(page).getByRole('button', { name: 'Anna Rossi', exact: true }).click();
    const panel = memberPanel(page, 'Anna Rossi');
    await expect(panel).toBeVisible();
    for (const title of ['Socio', 'Tessera e quota', 'Genitore e contatti', 'Modulo e consensi']) {
      await expect(panel.getByRole('heading', { name: title, exact: true })).toBeVisible();
    }
    await expect(panel).toContainText('Arachidi');
    await expect(panel).toContainText('Paola Rossi');

    await panel.getByRole('button', { name: 'Copia email di Anna Rossi' }).click();
    await expect(toast(page, 'Email copiata')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('g@example.com');

    await panel.getByRole('button', { name: 'Mail firma da inviare, Anna Rossi' }).click();
    await expect.poll(async () => (await driveMember(page, 'm0')).signedFormEmailSent, { timeout: 15_000 }).toBe(true);
    await expect(panel.getByRole('button', { name: 'Mail firma inviata, Anna Rossi' })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.locator('#btn-toggle-form-email-m0')).toContainText('Mail firma inviata');
  });

  test('"Modifica" chiude la scheda e apre la finestra di modifica; l\'icona della riga apre la stessa scheda', async ({
    page,
  }) => {
    await startOnMembers(page);
    await page.locator('#btn-member-quick-info-m1').click();
    const panel = memberPanel(page, 'Bruno Adulto');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Non autorizzato');
    await panel.getByRole('button', { name: 'Modifica', exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(
      memberPanel(page, 'Modifica Bruno Adulto').getByRole('button', { name: 'Salva le modifiche' }),
    ).toBeVisible();
  });

  test('"Elimina socio" lo toglie subito, anche da Drive; Annulla lo rimette con il movimento ricollegato', async ({
    page,
  }) => {
    await startOnMembers(page, (db) => {
      db.transactions = [
        ...(db.transactions || []),
        {
          id: 'tx-anna',
          date: '2027-03-01',
          category: 'Tessere',
          income: 20,
          expense: null,
          method: 'Bonifico',
          description: 'Quota tessera',
          memberId: 'm0',
        },
      ];
    });
    await registry(page).getByRole('button', { name: 'Anna Rossi', exact: true }).click();
    await memberPanel(page, 'Anna Rossi').getByRole('button', { name: 'Elimina socio' }).click();
    await expect(memberPanel(page, 'Anna Rossi')).toBeHidden();
    await expect(registry(page).getByRole('button', { name: 'Anna Rossi', exact: true })).toHaveCount(0);
    await expect.poll(async () => (await driveMemberIds(page)).includes('m0'), { timeout: 15_000 }).toBe(false);
    await expect.poll(async () => (await driveTx(page, 'tx-anna')).memberId, { timeout: 15_000 }).toBeUndefined();

    await toast(page, "Anna Rossi eliminato dall'anagrafica").getByRole('button', { name: 'Annulla' }).click();
    await expect(registry(page).getByRole('button', { name: 'Anna Rossi', exact: true })).toBeVisible();
    await expect.poll(async () => (await driveMemberIds(page))[0], { timeout: 15_000 }).toBe('m0');
    await expect.poll(async () => (await driveTx(page, 'tx-anna')).memberId, { timeout: 15_000 }).toBe('m0');
    expect((await driveTx(page, 'tx-anna')).relatedMemberName).toBeUndefined();
  });

  test('accessibilità della scheda (axe)', async ({ page }) => {
    await startOnMembers(page);
    await registry(page).getByRole('button', { name: 'Anna Rossi', exact: true }).click();
    await expect(memberPanel(page, 'Anna Rossi')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Nuovo socio e modifica (computer)', () => {
  test('"Nuovo socio": a vuoto dice cosa manca; adulto con incasso va su Drive; riaperto è vuoto', async ({ page }) => {
    await startOnMembers(page);
    await page.locator('#btn-members-new-member').click();
    const panel = newMemberPanel(page);
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Aggiungi socio' }).click();
    await expect(panel).toContainText('Scrivi nome e cognome.');
    await expect(panel.getByLabel(/^Nome e cognome\s*\(/)).toBeFocused();

    await panel.getByLabel(/^Nome e cognome\s*\(/).fill('Carla Nuova');
    await panel.getByLabel('Socio adulto (maggiorenne)').check();
    await expect(panel.getByLabel('Gruppo', { exact: true })).toHaveValue('Adulti');
    await panel.getByLabel("Registra l'incasso della tessera in cassa").check();
    await panel.getByLabel('Quota tessera (€)').fill('25');
    await panel.getByRole('button', { name: 'Aggiungi socio' }).click();
    await expect(panel).toBeHidden();
    await expect(toast(page, /Carla Nuova aggiunto ai soci, tessera fino al/)).toBeVisible();

    await expect
      .poll(async () => (await driveMembers(page)).some((m) => m.childName === 'Carla Nuova'), { timeout: 15_000 })
      .toBe(true);
    const carla = (await driveMembers(page)).find((m) => m.childName === 'Carla Nuova');
    expect(carla.isMinor).toBe(false);
    expect(carla.parentName).toBe('Carla Nuova');
    await expect
      .poll(async () => (await driveTransactions(page)).find((t) => t.memberId === carla.id), { timeout: 15_000 })
      .toMatchObject({ category: 'Tessere', income: 25, relatedMemberName: 'Carla Nuova' });

    await page.locator('#btn-members-new-member').click();
    await expect(newMemberPanel(page).getByLabel(/^Nome e cognome\s*\(/)).toHaveValue('');
  });

  test('"Modifica" dalla riga parte dai dati del socio e salva su Drive', async ({ page }) => {
    await startOnMembers(page);
    await registry(page).getByRole('button', { name: 'Modifica Anna Rossi', exact: true }).click();
    const panel = memberPanel(page, 'Modifica Anna Rossi');
    await expect(panel).toBeVisible();
    await expect(panel.getByLabel(/^Nome e cognome\s*\(/)).toHaveValue('Anna Rossi');
    await expect(panel.getByLabel('Codice fiscale', { exact: true })).toHaveValue('RSSNNA16A41F023X');
    await panel.getByLabel('Telefono').fill('3400000000');
    await panel.getByRole('button', { name: 'Salva le modifiche' }).click();
    await expect(panel).toBeHidden();
    await expect(toast(page, 'Dati di Anna Rossi aggiornati')).toBeVisible();
    await expect.poll(async () => (await driveMember(page, 'm0')).parentPhone, { timeout: 15_000 }).toBe('3400000000');
    expect((await driveMember(page, 'm0')).allergies).toBe('Arachidi');
  });
});

test.describe('Rinnovi (computer)', () => {
  const withExpired = (db: any) => {
    db.members[3] = {
      ...db.members[3],
      childName: 'Carlo Scaduto',
      membershipCardNumber: '25X3',
      expiryDate: '31/12/2025',
    };
  };

  test('la vista mostra chi va rinnovato; "Rinnova tessera" salva tessera, storico e incasso su Drive', async ({
    page,
  }) => {
    await startOnMembers(page, withExpired);
    await page.locator('#btn-members-open-renewals').click();
    const view = renewals(page);
    await expect(view.getByRole('button', { name: 'Da rinnovare (2)' })).toHaveAttribute('aria-pressed', 'true');
    await expect(view).toContainText('Carlo Scaduto');
    await expect(view).toContainText('Scaduta');
    await expect(view).toContainText('Anna Rossi');
    await expect(view).toContainText('Da pagare');
    await expect(view.getByRole('button', { name: 'Socio 10', exact: true })).toHaveCount(0);
    await view.getByRole('button', { name: 'Tutti i soci (250)' }).click();
    await expect(view.getByRole('button', { name: 'Socio 10', exact: true })).toBeVisible();
    await view.getByRole('button', { name: 'Da rinnovare (2)' }).click();

    await page.locator('#btn-member-renew-m3').click();
    const panel = memberPanel(page, 'Rinnova la tessera di Carlo Scaduto');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Tessera attuale: 25X3 · scade il 31 dicembre 2025');
    await panel.getByLabel('Nuovo numero di tessera').fill('27X3');
    await panel.getByLabel('Quota tessera (€)').fill('25');
    await panel.getByRole('button', { name: 'Rinnova tessera', exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(toast(page, /Tessera di Carlo Scaduto rinnovata fino al/)).toBeVisible();

    await expect
      .poll(async () => (await driveMember(page, 'm3')).membershipCardNumber, { timeout: 15_000 })
      .toBe('27X3');
    const carlo = await driveMember(page, 'm3');
    expect(carlo.cardHistory[0]).toMatchObject({ cardNumber: '25X3', expiryDate: '2025-12-31' });
    expect(carlo.expiryDate).not.toBe('2025-12-31');
    await expect
      .poll(async () => (await driveTransactions(page)).find((t) => t.memberId === 'm3'), { timeout: 15_000 })
      .toMatchObject({ category: 'Tessere', income: 25, relatedMemberName: 'Carlo Scaduto' });
  });

  test('accessibilità della vista e del pannello (axe)', async ({ page }) => {
    await startOnMembers(page, withExpired);
    await page.locator('#btn-members-open-renewals').click();
    await expectNoAxeViolations(page, '[data-testid="members-renewals"]');
    await page.locator('#btn-member-renew-m3').click();
    await expect(memberPanel(page, 'Rinnova la tessera di Carlo Scaduto')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Soci (telefono)', () => {
  test('vista Rinnovi come lista e pannello del rinnovo a tutto schermo, senza scorrimento orizzontale', async ({
    page,
  }) => {
    await startOnMembers(page, (db) => {
      db.members[2].expiryDate = '31/12/2025';
    });
    await page.setViewportSize(PHONE);
    await page.locator('#btn-members-open-renewals').click();
    const view = renewals(page);
    await expect(view.locator('table')).toHaveCount(0);
    await expect(view.getByRole('button', { name: LONG_NAME, exact: true })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, '[data-testid="members-renewals"]');
    await page.locator('#btn-member-renew-m2').click();
    const panel = memberPanel(page, `Rinnova la tessera di ${LONG_NAME}`);
    await expect(panel).toBeVisible();
    expect((await panel.boundingBox())?.width).toBe(PHONE.width);
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('"Nuovo socio" a tutto schermo, senza scorrimento orizzontale; axe', async ({ page }) => {
    await startOnMembers(page);
    await page.setViewportSize(PHONE);
    await page.locator('#btn-members-new-member').click();
    const panel = newMemberPanel(page);
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box?.width).toBe(PHONE.width);
    const overflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'dialog[open]');
  });

  test('dalla lista la scheda a tutto schermo con "Chiama" e "Scrivi"; nome lunghissimo senza scorrimento; axe', async ({
    page,
  }) => {
    await startOnMembers(page);
    await page.setViewportSize(PHONE);
    await registry(page).getByRole('button', { name: 'Anna Rossi', exact: true }).click();
    const panel = memberPanel(page, 'Anna Rossi');
    await expect(panel.getByRole('link', { name: 'Chiama' })).toHaveAttribute('href', 'tel:333987654');
    await expect(panel.getByRole('link', { name: 'Scrivi' })).toHaveAttribute('href', 'mailto:g@example.com');
    await expectNoAxeViolations(page, 'dialog[open]');
    await page.keyboard.press('Escape');

    await registry(page).getByRole('button', { name: LONG_NAME, exact: true }).click();
    const long = memberPanel(page, LONG_NAME);
    await expect(long).toBeVisible();
    const overflow = await long.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('lista senza tabella, "Filtri", menu della riga; nessuno scorrimento orizzontale', async ({ page }) => {
    await startOnMembers(page);
    await page.setViewportSize(PHONE);
    await expect(registry(page).locator('table')).toHaveCount(0);
    await expect(registry(page).getByRole('button', { name: LONG_NAME, exact: true })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    await registry(page).getByRole('button', { name: 'Filtri' }).click();
    await expect(page.locator('#select-members-status-filter')).toBeVisible();

    await registry(page).getByRole('button', { name: 'Altre azioni per Anna Rossi' }).click();
    await page.getByRole('menuitem', { name: 'Segna quota pagata' }).click();
    await expect.poll(async () => (await driveMember(page, 'm0')).isPaid, { timeout: 15_000 }).toBe(true);
    await expectNoAxeViolations(page, '[data-testid="members-registry"]');
  });
});

// Pacchetto D-2: pagina Scadenze (2b-8) e pagina Staff e compensi (2b-9), sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));

const shift = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
};
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const display = (d: Date) => iso(d).split('-').reverse().join('/');
const YEAR = new Date().getFullYear();

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function startOnDeadlines(page: Page) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.profile.customDeadlines = [{ id: 'cd-old', title: 'Rinnovo assicurazione', description: 'Polizza annuale',
        dueDate: '${iso(shift(15))}', category: 'fisco_inps', recurrenceLabel: 'Scadenza Manuale' }];
       db.profile.completedDeadlineIds = []; db.profile.deadlineOverrides = {}; db.grants = [];`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await nav(page).getByRole('button', { name: 'Scadenze', exact: true }).click();
  await expect(page.getByTestId('deadlines-list')).toBeVisible();
}

test.describe('Scadenze (computer)', () => {
  test('nuovo bando con la scadenza e il bando in Bandi; fatta con una nota; rimanda; elimina con Annulla', async ({
    page,
  }) => {
    await startOnDeadlines(page);
    const list = page.getByTestId('deadlines-list');
    await expect(page.getByTestId('deadline-row-cd-old')).toContainText(display(shift(15)));
    await expect(page.getByTestId('deadline-row-cd-old')).toContainText('Tra 15 giorni');

    await page.locator('#btn-open-add-custom-deadline').click();
    const form = panel(page, 'Nuova scadenza');
    await form.locator('#btn-save-custom-deadline').click();
    await expect(form).toContainText('Scrivi il titolo');
    await form.locator('#select-custom-deadline-category').selectOption('bandi_contributi');
    await form.locator('#input-custom-deadline-title').fill('Bando Sport e Natura');
    await form.locator('#input-custom-deadline-date').fill(iso(shift(10)));
    await form.locator('#checkbox-custom-deadline-create-grant').check();
    await form.locator('#input-custom-deadline-promoter').fill('Regione Toscana');
    await form.locator('#input-custom-deadline-amount').fill('1500');
    await form.locator('#btn-save-custom-deadline').click();
    await expect(toast(page, 'Scadenza salvata e bando creato in Bandi')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).grants.map((g: any) => `${g.title}|${g.promoter}`), { timeout: 15_000 })
      .toEqual(['Bando Sport e Natura|Regione Toscana']);
    const created = (await drive(page)).profile.customDeadlines.find((c: any) => c.title === 'Bando Sport e Natura');
    expect(created.dueDate).toBe(iso(shift(10)));
    const newRow = page.getByTestId(`deadline-row-${created.id}`);
    await expect(newRow).toContainText('Tra 10 giorni');

    // Fatta, con una nota: resta visibile con la nota; togliendo «Mostra anche quelle fatte» sparisce.
    await page.getByRole('button', { name: 'Altre azioni per Rinnovo assicurazione' }).click();
    await page.getByRole('menuitem', { name: 'Fatta, con una nota' }).click();
    const resolve = panel(page, 'Segna come fatta');
    await resolve.locator('#input-deadline-resolve-note').fill('Pagata in banca');
    await resolve.locator('#btn-deadline-resolve-save').click();
    await expect(toast(page, 'Scadenza segnata come fatta')).toBeVisible();
    await expect(page.getByTestId('deadline-row-cd-old')).toContainText('Pagata in banca');
    await expect(page.getByLabel('Fatta: Rinnovo assicurazione')).toBeChecked();
    await expect
      .poll(async () => (await drive(page)).profile.deadlineOverrides?.['cd-old']?.resolutionNote, { timeout: 15_000 })
      .toBe('Pagata in banca');
    expect((await drive(page)).profile.completedDeadlineIds).toContain('cd-old');
    await list.getByLabel('Mostra anche quelle fatte').uncheck();
    await expect(page.getByTestId('deadline-row-cd-old')).toHaveCount(0);
    await expect.poll(async () => (await drive(page)).profile.hideResolvedDeadlines, { timeout: 15_000 }).toBe(true);
    await list.getByLabel('Mostra anche quelle fatte').check();
    await expect(page.getByTestId('deadline-row-cd-old')).toBeVisible();

    // Rimanda il bando di 40 giorni.
    await page.getByRole('button', { name: 'Altre azioni per Bando Sport e Natura' }).click();
    await page.getByRole('menuitem', { name: 'Rimanda' }).click();
    const postpone = panel(page, 'Rimanda la scadenza');
    await postpone.locator('#input-deadline-postpone-date').fill(iso(shift(40)));
    await postpone.locator('#btn-deadline-postpone-save').click();
    await expect(toast(page, `Scadenza rimandata al ${display(shift(40))}`)).toBeVisible();
    await expect(newRow).toContainText('Tra 40 giorni');
    await expect
      .poll(async () => (await drive(page)).profile.deadlineOverrides?.[created.id]?.customDueDate, { timeout: 15_000 })
      .toBe(iso(shift(40)));

    // Elimina subito, poi «Annulla»: torna com'era, anche con lo stato «fatta».
    await page.getByRole('button', { name: 'Altre azioni per Rinnovo assicurazione' }).click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    await expect(page.getByTestId('deadline-row-cd-old')).toHaveCount(0);
    await expect
      .poll(async () => (await drive(page)).profile.customDeadlines.map((c: any) => c.id), { timeout: 15_000 })
      .toEqual([created.id]);
    await toast(page, 'Scadenza «Rinnovo assicurazione» eliminata').getByRole('button', { name: 'Annulla' }).click();
    await expect(page.getByTestId('deadline-row-cd-old')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).profile.customDeadlines.map((c: any) => c.id).sort(), { timeout: 15_000 })
      .toEqual([created.id, 'cd-old'].sort());
    expect((await drive(page)).profile.completedDeadlineIds).toContain('cd-old');
  });
});

test.describe('Scadenze (telefono)', () => {
  test('righe senza scorrimento orizzontale e senza problemi di accessibilità', async ({ page }) => {
    await startOnDeadlines(page);
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('deadline-row-cd-old')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'main');
  });
});

async function startOnStaff(page: Page) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.profile.activeYear = ${YEAR};
       db.profile.staffThresholds = { inpsExemption: 5000, irpefExemption: 15000, warningPercent: 80 };
       db.staff = [{ id: 'st-1', name: 'Anna Bianchi', role: 'Istruttrice', otherAssociationsCompensation: 0 }];
       db.transactions = [{ id: 'tx-a', date: '${YEAR}-01-02', category: 'Staff', method: 'Bonifico', income: null,
         expense: 4000, description: 'Anna Bianchi - Quota lavoro sportivo dilettantistico', staffId: 'st-1',
         staffPaymentKind: 'compenso_sportivo', relatedMemberName: 'Anna Bianchi' }];`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await nav(page).getByRole('button', { name: 'Staff e compensi', exact: true }).click();
  await expect(page.getByTestId('staff-payments')).toBeVisible();
}

test.describe('Staff e compensi (computer)', () => {
  test("nuovo collaboratore; compenso con l'avviso della soglia e movimento in Cassa; quietanza", async ({ page }) => {
    await startOnStaff(page);
    await expect(page.getByTestId('staff-card-st-1')).toContainText('Vicino alla soglia INPS');

    await page.locator('#btn-staff-new-member').click();
    const member = panel(page, 'Nuovo collaboratore');
    await member.locator('#btn-staff-save').click();
    await expect(member).toContainText('Scrivi nome e cognome');
    await member.locator('#input-staff-name').fill('Marco Verdi');
    await member.locator('#input-staff-other-comp').fill('300');
    await member.locator('#btn-staff-save').click();
    await expect(toast(page, 'Collaboratore Marco Verdi aggiunto')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).staff.map((s: any) => `${s.name}|${s.otherAssociationsCompensation}`), {
        timeout: 15_000,
      })
      .toEqual(['Anna Bianchi|0', 'Marco Verdi|300']);

    await page.getByRole('button', { name: 'Altre azioni per Anna Bianchi' }).click();
    await page.getByRole('menuitem', { name: 'Registra compenso' }).click();
    const pay = panel(page, 'Registra compenso');
    await expect(pay.locator('#select-staff-pay-worker')).toHaveValue('st-1');
    await pay.locator('#input-staff-pay-amount').fill('1200');
    await expect(pay.getByTestId('staff-pay-thresholds')).toContainText('Supera la soglia INPS');
    await pay.locator('#input-staff-pay-notes').fill('Campo estivo');
    await pay.locator('#btn-staff-pay-save').click();
    await expect(toast(page, 'Compenso di Anna Bianchi registrato in Cassa')).toBeVisible();
    await expect
      .poll(
        async () =>
          (await drive(page)).transactions
            .filter((t: any) => t.staffId === 'st-1')
            .map((t: any) => `${t.expense}|${t.category}|${t.description}`),
        { timeout: 15_000 },
      )
      .toContain('1200|Staff|Anna Bianchi - Quota lavoro sportivo dilettantistico (Campo estivo)');
    await expect(page.getByTestId('staff-card-st-1')).toContainText('Oltre la soglia INPS');

    await page.getByRole('button', { name: `Quietanza del 02/01/${YEAR} per Anna Bianchi` }).click();
    const q = panel(page, `Quietanza del 02/01/${YEAR} per Anna Bianchi`);
    const doc = q.frameLocator('iframe[title="Anteprima della quietanza"]');
    await expect(doc.locator('body')).toContainText('Anna Bianchi');
    await expect(doc.locator('body')).toContainText(/4\.?000,00/);
    await expect(doc.locator('body')).toContainText('36/2021');
    await expect(q.locator('#btn-staff-quietanza-print')).toBeVisible();
  });

  test('elimina con Annulla ricollega i pagamenti; le soglie si cambiano da «Altro»', async ({ page }) => {
    await startOnStaff(page);

    await page.getByRole('button', { name: 'Altre azioni per Anna Bianchi' }).click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    await expect(page.getByTestId('staff-card-st-1')).toHaveCount(0);
    await expect.poll(async () => (await drive(page)).staff.length, { timeout: 15_000 }).toBe(0);
    await toast(page, 'Collaboratore Anna Bianchi eliminato').getByRole('button', { name: 'Annulla' }).click();
    await expect(page.getByTestId('staff-card-st-1')).toBeVisible();
    await expect
      .poll(
        async () => {
          const db = await drive(page);
          return `${db.staff.map((s: any) => s.id)}|${db.transactions.find((t: any) => t.id === 'tx-a')?.staffId}`;
        },
        { timeout: 15_000 },
      )
      .toBe('st-1|st-1');

    await page.getByTestId('staff-header').getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Soglie dei compensi' }).click();
    const th = panel(page, 'Soglie dei compensi');
    await th.locator('#input-staff-threshold-inps').fill('10000');
    await th.locator('#btn-staff-thresholds-save').click();
    await expect(toast(page, 'Soglie salvate')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).profile.staffThresholds?.inpsExemption, { timeout: 15_000 })
      .toBe(10000);
    await expect(page.getByTestId('staff-card-st-1')).toContainText('Entro le soglie');
  });
});

test.describe('Staff e compensi (telefono)', () => {
  test('registro come elenco, senza tabella né scorrimento orizzontale; accessibile', async ({ page }) => {
    await startOnStaff(page);
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('staff-payments').locator('table')).toHaveCount(0);
    await expect(page.getByTestId('staff-payment-tx-a')).toContainText('Anna Bianchi');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'main');
  });
});

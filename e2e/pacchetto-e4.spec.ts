// Pacchetto E-4: collaboratore collegato al socio dell'ASD, sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const YEAR = new Date().getFullYear();
const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const driveStaff = (p: Page): Promise<any[]> => p.evaluate(() => JSON.parse((window as any).__drive.content).staff);

const socio = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id,
  isMinor: false,
  childName: name,
  birthDate: '1990-01-01',
  birthPlace: 'Massa',
  group: 'Adulti',
  childFiscalCode: id === 'm-sara' ? 'FRRSRA90A41F023X' : 'BNCNNA88B42F023Y',
  childAddress: '',
  parentName: name,
  parentFiscalCode: '',
  parentPhone: id === 'm-sara' ? '333 1112223' : '',
  parentEmail: id === 'm-sara' ? 'sara@example.org' : '',
  membershipCardNumber: id === 'm-sara' ? '42' : '17',
  isPaid: true,
  cardIssueDate: `${YEAR - 1}-01-10`,
  expiryDate: `${YEAR + 1}-08-31`,
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: true,
  ...over,
});

async function start(page: Page) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.profile.activeYear = ${YEAR};
       db.members = [...${JSON.stringify([
         socio('m-sara', 'Sara Ferrari'),
         // Tessera scaduta il 31/12 dell'anno scorso.
         socio('m-anna', 'Anna Bianchi', { expiryDate: `${YEAR - 1}-12-31` }),
       ])}, ...(db.members || []).slice(2)];
       db.staff = [{ id: 'st-1', name: 'Anna Bianchi', role: 'Istruttrice', otherAssociationsCompensation: 0 }];
       db.transactions = [];`,
    ) as (db: unknown) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await nav(page).getByRole('button', { name: 'Staff e compensi', exact: true }).click();
  await expect(page.getByTestId('staff-card-st-1')).toBeVisible();
}

test.describe('Collaboratore e socio (computer)', () => {
  test('nuovo collaboratore da un socio: i dati arrivano dal socio, la scheda mostra la tessera', async ({ page }) => {
    await start(page);
    await page.locator('#btn-staff-new-member').click();
    const form = panel(page, 'Nuovo collaboratore');
    await form.getByRole('combobox', { name: 'Socio collegato' }).fill('Sara');
    await form.getByRole('option', { name: /Sara Ferrari · Tessera n\. 42/ }).click();
    await expect(form.locator('#input-staff-name')).toHaveValue('Sara Ferrari');
    await expect(form.locator('#input-staff-fiscal-code')).toHaveValue('FRRSRA90A41F023X');
    await expect(form.locator('#input-staff-phone')).toHaveValue('333 1112223');
    await expect(form.locator('#input-staff-email')).toHaveValue('sara@example.org');
    await expect(form.getByText('Note o appunti')).toBeVisible();
    await form.locator('#btn-staff-save').click();

    await expect
      .poll(async () => (await driveStaff(page)).map((s) => `${s.name}|${s.memberId ?? ''}|${s.fiscalCode ?? ''}`), {
        timeout: 15_000,
      })
      .toContain('Sara Ferrari|m-sara|FRRSRA90A41F023X');
    const card = page.locator('[data-testid^="staff-card-"]').filter({ hasText: 'Sara Ferrari' });
    await expect(card).toContainText('Tessera n. 42');
    await card.getByRole('button', { name: 'Altre azioni per Sara Ferrari' }).click();
    await expect(page.getByRole('menuitem', { name: 'Collega a un socio' })).toHaveCount(0);
  });

  test('collegare in un secondo momento; con la tessera scaduta il compenso sportivo lo dice', async ({ page }) => {
    await start(page);
    await page.getByRole('button', { name: 'Altre azioni per Anna Bianchi' }).click();
    await page.getByRole('menuitem', { name: 'Collega a un socio' }).click();
    const form = panel(page, 'Modifica Anna Bianchi');
    await form.getByRole('combobox', { name: 'Socio collegato' }).fill('Anna');
    await form.getByRole('option', { name: /Anna Bianchi · Tessera n\. 17/ }).click();
    await expect(form.locator('#input-staff-fiscal-code')).toHaveValue('BNCNNA88B42F023Y');
    await form.locator('#btn-staff-save').click();
    await expect
      .poll(async () => (await driveStaff(page)).find((s) => s.id === 'st-1')?.memberId, { timeout: 15_000 })
      .toBe('m-anna');
    await expect(page.getByTestId('staff-card-st-1')).toContainText('Tessera n. 17');

    await page.getByRole('button', { name: 'Altre azioni per Anna Bianchi' }).click();
    await page.getByRole('menuitem', { name: 'Registra compenso' }).click();
    const pay = panel(page, 'Registra compenso');
    await expect(pay.getByTestId('staff-pay-membership')).toHaveText(`Tessera scaduta il 31/12/${YEAR - 1}.`);
    await pay.getByLabel('Rimborso spese').check();
    await expect(pay.getByTestId('staff-pay-membership')).toHaveCount(0);
  });
});

test.describe('Collaboratore e socio (telefono)', () => {
  test('modulo a 390 px con il socio collegato: nessuno scorrimento orizzontale, axe', async ({ page }) => {
    await start(page);
    await page.setViewportSize(PHONE);
    await page.locator('#btn-staff-new-member').click();
    const form = panel(page, 'Nuovo collaboratore');
    await form.getByRole('combobox', { name: 'Socio collegato' }).fill('Sara');
    await form.getByRole('option', { name: /Sara Ferrari/ }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const results = await new AxeBuilder({ page })
      .include('dialog[open]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

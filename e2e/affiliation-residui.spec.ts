// FIX 10 — Soci ed Eventi non salvano né propongono dati di un'altra associazione.
// SE UN TEST FALLISCE: un'associazione CSEN/UISP potrebbe ritrovarsi "In emissione US ACLI" come numero
// tessera, o eventi nuovi con luogo e prezzi di Apuacamp. Non disattivare il test: correggi la modifica.
import { expect, test, type Page } from '@playwright/test';
import { SEED_MEMBERS, driveMembers, expectDriveIntact, login, openApp, saves, waitDriveLoaded } from './helpers';

async function setDriveDb(p: Page, patch: (db: any) => void) {
  await p.evaluate((fnSrc) => {
    const w = window as any;
    const db = JSON.parse(w.__drive.content);
    // eslint-disable-next-line no-new-func
    new Function('db', fnSrc)(db);
    w.__drive.content = JSON.stringify(db);
  }, `(${patch.toString()})(db)`);
}

const driveCardNumbers = (p: Page): Promise<string[]> =>
  p.evaluate(() =>
    (JSON.parse((window as any).__drive.content).members || []).map((m: any) => m.membershipCardNumber || '')
  );

test.describe('Nessun dato di un\'altra associazione in Soci ed Eventi', () => {
  test('rinnovo tessera senza numero: "In emissione CSEN", mai US ACLI', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.profile.affiliation = 'Affiliata CSEN';
    });
    await login(page);
    await waitDriveLoaded(page);

    await page.getByRole('button', { name: /^Soci \d+$/ }).click();
    await page.locator('[title="Inserisci Nuova Tessera / Rinnova (anche Tessera 365)"]').first().click();
    await page.getByRole('button', { name: 'Conferma Nuova Tessera / Rinnovo' }).click();

    await expect.poll(async () => (await driveCardNumbers(page)).includes('In emissione CSEN'), { timeout: 15_000 }).toBe(true);
    expect((await driveCardNumbers(page)).some((n) => /US ACLI/.test(n))).toBe(false);
    await expectDriveIntact(page);
  });

  test('tessera creata da un\'iscrizione evento: "In emissione CSEN", mai US ACLI', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.profile.affiliation = 'Affiliata CSEN';
      db.events = [
        {
          id: 'ev-e2e', name: 'Uscita di prova', category: 'rifugio', date: '2027-05-15', location: 'Rifugio',
          memberPrice: 100, nonMemberPrice: 110, status: 'aperto',
        },
      ];
      db.bookings = [
        {
          id: 'bk-e2e', eventId: 'ev-e2e', eventName: 'Uscita di prova', childName: 'Zeno Nuovissimo',
          parentName: 'Ada Nuovissimo', confirmed: true, depositAmount: 0, balanceAmount: 100,
          isDepositPaid: false, isBalancePaid: false, totalPrice: 100, annualCardValid: false,
          extraInsurancePaid: false, paymentMethod: 'Bonifico',
        },
      ];
    });
    await login(page);
    await waitDriveLoaded(page);

    await page.getByRole('button', { name: 'Eventi e iscrizioni' }).first().click();
    await page.locator('#btn-event-sync-card-bk-e2e').click();
    await page.locator('#btn-confirm-event-member-sync').click();

    await expect.poll(async () => (await driveCardNumbers(page)).includes('In emissione CSEN'), { timeout: 15_000 }).toBe(true);
    expect((await driveCardNumbers(page)).some((n) => /US ACLI/.test(n))).toBe(false);
    // Il socio nuovo si aggiunge: 250 + 1, e nessun salvataggio ha ridotto i soci
    expect(await driveMembers(page)).toBe(SEED_MEMBERS + 1);
    expect((await saves(page)).filter((s) => (s.members ?? 0) < SEED_MEMBERS)).toEqual([]);
  });

  test('nuovo evento: niente luogo, prezzi o ente di Apuacamp', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.profile.affiliation = 'Affiliata CSEN';
    });
    await login(page);
    await waitDriveLoaded(page);

    await page.getByRole('button', { name: 'Eventi e iscrizioni' }).first().click();
    await page.getByRole('button', { name: /Nuovo Evento|Crea Primo Evento/ }).first().click();

    const form = page.locator('form').filter({ hasText: /Crea Evento/ });
    await expect(form).toBeVisible();
    const values = await form.locator('input, textarea').evaluateAll((els) =>
      els.map((e) => (e as HTMLInputElement).value)
    );
    const all = values.join(' | ');
    expect(all).not.toContain('Alpi Apuane');
    expect(all).not.toContain('US ACLI');
    expect(all).toContain('Tessera CSEN in corso di validità');
    expect(values).not.toContain('130');
    expect(values).not.toContain('140');
  });
});

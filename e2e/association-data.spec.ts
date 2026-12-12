// FIX 8 — Ogni associazione vede SOLO i propri dati: niente saldi, prezzi, ente o anni di un'altra.
// SE UN TEST FALLISCE: un'associazione potrebbe ritrovarsi su ricevute, cassa o tessere i valori
// di un'altra (es. Apuacamp) o un anno fisso. Non disattivare il test: correggi la modifica.
import { expect, test, type Page } from '@playwright/test';
import { expectDriveIntact, login, openApp, openFirstMemberReceipt, waitDriveLoaded } from './helpers';

/** Modifica il database sul finto Drive PRIMA del login (come se fosse un'altra associazione). */
async function setDriveDb(p: Page, patch: (db: any) => void) {
  await p.evaluate((fnSrc) => {
    const w = window as any;
    const db = JSON.parse(w.__drive.content);
    // eslint-disable-next-line no-new-func
    new Function('db', fnSrc)(db);
    w.__drive.content = JSON.stringify(db);
  }, `(${patch.toString()})(db)`);
}

test.describe('Dati della propria associazione', () => {
  test('ricevuta tessera: ente e prezzo dell\'associazione, non quelli di Apuacamp', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.profile.affiliation = 'Affiliata CSEN';
      db.profile.cardTypes = db.profile.cardTypes.map((c: any) => (c.id === 'Gold' ? { ...c, defaultPrice: 18 } : c));
    });
    await login(page);
    await waitDriveLoaded(page);
    await openFirstMemberReceipt(page);

    const dialog = page.locator('body');
    await expect(dialog).toContainText('copertura assicurativa CSEN');
    await expect(dialog).not.toContainText('US ACLI');
    // Importo proposto = prezzo configurato per la tessera Gold (18), non 20 scritto nel codice
    const amounts = await page.locator('input[type="number"]').evaluateAll((els) =>
      els.map((e) => (e as HTMLInputElement).value)
    );
    expect(amounts).toContain('18');
    await expectDriveIntact(page);
  });

  test('fondo cassa: proposto il saldo finale dell\'anno precedente di QUESTA associazione', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.profile.activeYear = 2027;
      db.archivedYears = [
        {
          id: 'arch-2026', year: 2026, archivedAt: '2027-01-05',
          summary: {
            initialFund: 0, totalIncome: 0, totalExpense: 0, netBalance: 0,
            finalTotalBalance: 1500.5, finalBankBalance: 1200.5, finalCashBalance: 300, finalPaypalBalance: 0,
            membersCount: 0, eventsCount: 0, bookingsCount: 0,
          },
          transactions: [], events: [], bookings: [], gadgetOrders: [], membersSnapshot: [],
        },
      ];
    });
    await login(page);
    await waitDriveLoaded(page);
    await page.getByRole('button', { name: 'Cassa', exact: true }).first().click();
    // Redesign 2b-2b: "Fondo iniziale e conti" nei saldi della Cassa.
    await page.locator('#btn-cashflow-open-funds').click();

    await expect(page.locator('body')).not.toContainText('11.805,47');
    const useClosing = page.getByRole('button', { name: /Usa i saldi finali del 2026/ });
    await expect(useClosing).toContainText(/1\.?500,50/);
    await useClosing.click();
    // Redesign 2b-2b: gli importi si scrivono con la virgola.
    await expect(page.getByLabel('Banca (€)')).toHaveValue('1200,5');
    await expect(page.getByLabel('Contanti (€)')).toHaveValue('300');
  });

  test('fondo cassa senza archivio dell\'anno precedente: nessun saldo proposto', async ({ page }) => {
    await openApp(page);
    await login(page);
    await waitDriveLoaded(page);
    await page.getByRole('button', { name: 'Cassa', exact: true }).first().click();
    // Redesign 2b-2b: "Fondo iniziale e conti" nei saldi della Cassa.
    await page.locator('#btn-cashflow-open-funds').click();
    await expect(page.getByRole('button', { name: 'Metti a zero banca, PayPal e contanti' })).toBeVisible();
    await expect(page.locator('#btn-use-previous-year-closing')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('11.805,47');
  });

  test('socio senza data di emissione tessera: nessuna data finta mostrata o usata per la scadenza', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.members[0] = { ...db.members[0], cardIssueDate: '', expiryDate: '', cardValidityType: 'solare' };
    });
    await login(page);
    await waitDriveLoaded(page);
    await page.getByRole('button', { name: /^Soci \d+$/ }).click();
    await page.getByRole('button', { name: 'Modifica Socio 0', exact: true }).click();

    // Redesign 2b-5c: modulo "Modifica {nome}" nel pannello laterale.
    const panel = page.getByRole('dialog', { name: 'Modifica Socio 0', exact: true });
    const issueInput = panel.getByLabel('Data di emissione', { exact: true });
    await expect(issueInput).toHaveValue('');
    // Scegliendo la formula di validità, la data di emissione usata (oggi) viene anche mostrata
    const validity = panel.getByLabel('Formula', { exact: true });
    await validity.selectOption('solare');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    await expect(issueInput).toHaveValue(today);
  });

  test('anno attivo fuori dal 2026–2029: il selettore lo mostra e propone gli anni vicini a oggi', async ({ page }) => {
    await openApp(page);
    await setDriveDb(page, (db) => {
      db.profile.activeYear = 2031;
    });
    await login(page);
    await waitDriveLoaded(page);
    await page.locator('#btn-header-year-picker').click();
    await expect(page.locator('#btn-header-select-year-2031')).toBeVisible();
    const thisYear = new Date().getFullYear();
    await expect(page.locator(`#btn-header-select-year-${thisYear + 2}`)).toBeVisible();
  });
});

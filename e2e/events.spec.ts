// Redesign tappa 2b-1 — Pagina Eventi nel nuovo stile (finto Google Drive).
// SE UN TEST FALLISCE: un comando dell'evento non si trova più, l'eliminazione non chiede conferma
// o la pagina non è accessibile o non entra nello schermo del telefono. Correggi la modifica, non il test.
import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const LONG_NAME = 'Campo estivo in tenda sulle Alpi Apuane con escursioni, laboratori e notte in rifugio 2027';

const header = (p: Page) => p.getByTestId('events-header');
const chooser = (p: Page) => p.getByRole('group', { name: 'Scegli evento' });
const driveEvents = (p: Page): Promise<{ id: string; name: string }[]> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).events || []);
const driveIds = (p: Page, key: 'bookings' | 'transactions'): Promise<string[]> =>
  p.evaluate((k) => (JSON.parse((window as any).__drive.content)[k] || []).map((x: { id: string }) => x.id), key);
const driveTxBooking = (p: Page): Promise<Record<string, string | undefined>> =>
  p.evaluate(() =>
    Object.fromEntries(
      (JSON.parse((window as any).__drive.content).transactions || []).map((t: { id: string; bookingId?: string }) => [t.id, t.bookingId]),
    ),
  );

interface SeedOptions {
  events?: number;
  firstName?: string;
  withForm?: boolean;
  /** Movimenti in cassa collegati all'iscrizione bk-1. */
  linkedTransactions?: number;
  /** Iscrizioni dell'evento ev-1 al posto di quella predefinita. */
  bookings?: object[];
  /** Soci che prendono il posto dei primi dell'anagrafica (il totale resta quello del finto Drive). */
  members?: object[];
  /** Altri movimenti in cassa da aggiungere. */
  transactions?: object[];
  /** Collaboratori dello staff al posto di quelli del finto Drive. */
  staff?: object[];
}

/** Apre l'app con N eventi (il primo con un iscritto) e va in Eventi. */
async function startOnEvents(
  page: Page,
  { events = 2, firstName = 'Uscita al rifugio', withForm = false, linkedTransactions = 0, bookings, members = [], transactions = [], staff }: SeedOptions = {},
) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.events = ${JSON.stringify(
        Array.from({ length: events }, (_, i) => ({
          id: `ev-${i + 1}`,
          name: i === 0 ? firstName : `Campo estivo ${i + 1}`,
          category: 'rifugio',
          date: '2027-05-15',
          location: 'Rifugio',
          memberPrice: 100,
          nonMemberPrice: 120,
          status: 'aperto',
          ...(withForm && i === 0 ? { googleFormUrl: 'https://forms.example.org/modulo' } : {}),
        })),
      )};
      db.members = [...${JSON.stringify(members)}, ...(db.members || []).slice(${members.length})];
      db.bookings = ${JSON.stringify(
        bookings ?? (events > 0
          ? [
              {
                id: 'bk-1', eventId: 'ev-1', eventName: firstName, childName: 'Zeno Prova', parentName: 'Ada Prova',
                confirmed: true, depositAmount: 0, balanceAmount: 100, isDepositPaid: false, isBalancePaid: false,
                totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico',
              },
            ]
          : []),
      )};
      db.transactions = [...(db.transactions || []), ...${JSON.stringify(
        Array.from({ length: linkedTransactions }, (_, i) => ({
          id: `tx-bk-${i + 1}`, date: '2027-04-0' + (i + 1), category: 'Evento', income: 30, expense: null,
          method: 'Bonifico', description: `Quota ${i + 1} Zeno Prova`, bookingId: 'bk-1',
        })),
      )}, ...${JSON.stringify(transactions)}];
      ${staff ? `db.staff = ${JSON.stringify(staff)};` : ''}`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  await page.getByRole('button', { name: 'Eventi e iscrizioni' }).first().click();
  await expect(header(page)).toBeVisible();
}

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Testata di Eventi (computer)', () => {
  test('scegliendo il secondo evento cambia il titolo', async ({ page }) => {
    await startOnEvents(page);
    await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('Uscita al rifugio');
    await expect(chooser(page).getByRole('button', { name: 'Uscita al rifugio 1' })).toHaveAttribute('aria-pressed', 'true');
    await chooser(page).getByRole('button', { name: 'Campo estivo 2 0' }).click();
    await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('Campo estivo 2');
    await expect(chooser(page).getByRole('button', { name: 'Campo estivo 2 0' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('il menu "Altro" ha tutti i comandi dell\'evento', async ({ page }) => {
    await startOnEvents(page);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await expect(page.getByRole('menuitem')).toHaveText([
      'Modifica evento',
      'Scarica modello Excel',
      'Importa iscritti da Excel',
      'Salva foglio su Drive',
      'Crea o modifica Modulo Google',
      'Sincronizza risposte del modulo',
      'Elimina evento',
    ]);
  });

  test('con un Modulo Google c\'è anche "Apri Modulo Google"', async ({ page }) => {
    await startOnEvents(page, { withForm: true });
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await expect(page.getByRole('menuitem', { name: 'Apri Modulo Google' })).toBeVisible();
    await expect(page.getByRole('menuitem')).toHaveCount(8);
  });

  test('"Elimina evento" chiede conferma; Annulla non elimina, la conferma sì', async ({ page }) => {
    await startOnEvents(page);
    const dialog = page.getByRole('dialog', { name: 'Eliminare Uscita al rifugio?' });

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Elimina evento' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Verrà eliminata anche la sua iscrizione.');
    await dialog.getByRole('button', { name: 'Annulla' }).click();
    await expect(dialog).toBeHidden();
    await expect(chooser(page).getByRole('button', { name: 'Uscita al rifugio 1' })).toBeVisible();

    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Elimina evento' }).click();
    await dialog.getByRole('button', { name: 'Elimina evento' }).click();
    await expect(chooser(page).getByRole('button', { name: /^Uscita al rifugio/ })).toHaveCount(0);
    await expect.poll(async () => (await driveEvents(page)).map((e) => e.id), { timeout: 15_000 }).toEqual(['ev-2']);
  });

  test('senza eventi: "Crea evento" apre il modulo', async ({ page }) => {
    await startOnEvents(page, { events: 0 });
    await expect(header(page)).toContainText('Nessun evento');
    await expect(page.locator('#btn-events-add-participant')).toHaveCount(0);
    await header(page).getByRole('button', { name: 'Crea evento' }).click();
    await expect(page.getByRole('dialog', { name: 'Nuovo evento' }).locator('form')).toBeVisible();
  });

  test('accessibilità della testata (axe)', async ({ page }) => {
    await startOnEvents(page);
    await expectNoAxeViolations(page, '[data-testid="events-header"]');
  });
});

test.describe('Testata di Eventi (telefono)', () => {
  // Si entra da computer (il pulsante di accesso sta nella barra laterale), poi si passa a 390 px.
  test('accessibilità della testata (axe)', async ({ page }) => {
    await startOnEvents(page);
    await page.setViewportSize(PHONE);
    await expectNoAxeViolations(page, '[data-testid="events-header"]');
  });

  test('con un nome lunghissimo la pagina non scorre in orizzontale', async ({ page }) => {
    await startOnEvents(page, { firstName: LONG_NAME });
    await page.setViewportSize(PHONE);
    await expect(header(page).getByRole('heading', { level: 2 })).toHaveText(LONG_NAME);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(PHONE.width);
  });
});

test.describe('Ritiro di un iscritto (computer)', () => {
  const withdraw = async (page: Page) => {
    await page.getByRole('button', { name: 'Altre azioni per Zeno Prova' }).click();
    await page.getByRole('menuitem', { name: 'Ritira iscrizione' }).click();
  };
  const participants = (p: Page) => p.getByTestId('events-participants');
  const toast = (p: Page) => p.getByRole('status').filter({ hasText: 'Iscrizione di Zeno Prova ritirata' });

  test('senza movimenti si ritira subito; Annulla lo rimette, anche su Drive', async ({ page }) => {
    await startOnEvents(page);
    await expect(participants(page).getByRole('button', { name: 'Zeno Prova', exact: true })).toBeVisible();
    await withdraw(page);
    await expect(toast(page)).toBeVisible();
    await expect(participants(page)).toContainText('Nessun iscritto');
    await expect.poll(() => driveIds(page, 'bookings'), { timeout: 15_000 }).toEqual([]);

    await toast(page).getByRole('button', { name: 'Annulla' }).click();
    await expect(participants(page).getByRole('button', { name: 'Zeno Prova', exact: true })).toBeVisible();
    await expect.poll(() => driveIds(page, 'bookings'), { timeout: 15_000 }).toEqual(['bk-1']);
  });

  test('con 2 movimenti: "Eliminali dalla cassa" toglie tutto; Annulla rimette iscrizione e movimenti collegati', async ({ page }) => {
    await startOnEvents(page, { linkedTransactions: 2 });
    await withdraw(page);
    const dialog = page.getByRole('dialog', { name: "Ritirare l'iscrizione di Zeno Prova?" });
    await expect(dialog).toContainText('Ci sono 2 movimenti in cassa collegati');
    await expect(dialog.getByRole('button', { name: 'Tienili in cassa' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Eliminali dalla cassa' }).click();
    await expect(toast(page)).toBeVisible();
    await expect.poll(() => driveIds(page, 'bookings'), { timeout: 15_000 }).toEqual([]);
    await expect.poll(async () => (await driveIds(page, 'transactions')).filter((id) => id.startsWith('tx-bk-'))).toEqual([]);

    await toast(page).getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(() => driveIds(page, 'bookings'), { timeout: 15_000 }).toEqual(['bk-1']);
    await expect
      .poll(async () => {
        const links = await driveTxBooking(page);
        return [links['tx-bk-1'], links['tx-bk-2']];
      })
      .toEqual(['bk-1', 'bk-1']);
  });

  test('con la scheda in sola lettura il ritiro non avviene', async ({ context }) => {
    const first = await context.newPage();
    await startOnEvents(first);
    const second = await context.newPage();
    await second.goto('/');
    await second.locator('#other-tab-overlay').getByRole('button', { name: 'Usa questa scheda' }).click();
    await expect(first.locator('#other-tab-overlay')).toBeVisible({ timeout: 10_000 });

    // L'overlay blocca i clic: si chiama il pulsante direttamente, per provare che anche l'app rifiuta.
    await first.getByRole('button', { name: 'Altre azioni per Zeno Prova' }).dispatchEvent('click');
    await first.getByRole('menuitem', { name: 'Ritira iscrizione' }).dispatchEvent('click');
    await expect(first.getByText('Modifica NON salvata')).toBeVisible();
    // Controllo in negativo: si lascia all'app il tempo di mostrare un eventuale messaggio, poi si conta.
    // Cercato per testo (non per ruolo): l'overlay nasconde il resto della pagina ai lettori di schermo.
    await first.waitForTimeout(500);
    expect(await first.getByText('Iscrizione di Zeno Prova ritirata').count()).toBe(0);
    await expect(participants(first).getByRole('button', { name: 'Zeno Prova', exact: true })).toBeVisible();
  });
});

// --- Iscritti (redesign 2b-1b) ---------------------------------------------------------------

const member = (id: string, childName: string, extra: object = {}) => ({
  id, childName, birthDate: '2016-03-10', birthPlace: 'Massa', group: '6-11', childFiscalCode: '', childAddress: '',
  parentName: 'Genitore ' + childName, parentFiscalCode: '', parentPhone: '', parentEmail: '', membershipCardNumber: '',
  isPaid: true, expiryDate: '2027-12-31', insuranceType: 'Base', photoConsent: true, allergies: '', notesConditions: '',
  formSignedAndArchived: true, ...extra,
});
const booking = (id: string, childName: string, extra: object = {}) => ({
  id, eventId: 'ev-1', eventName: 'Uscita al rifugio', childName, parentName: 'Genitore ' + childName,
  confirmed: true, depositAmount: 30, balanceAmount: 70, isDepositPaid: false, isBalancePaid: false,
  totalPrice: 100, annualCardValid: false, extraInsurancePaid: false, paymentMethod: 'Bonifico', ...extra,
});
const THREE = {
  members: [
    member('m-al', 'Bianca Allergica', { allergies: 'Arachidi' }),
    member('m-nf', 'Carlo Senzafoto', { photoConsent: false }),
  ],
  bookings: [
    booking('bk-a', 'Bianca Allergica', { memberId: 'm-al', confirmed: false, parentPhone: '+39 333 123 4567' }),
    booking('bk-b', 'Carlo Senzafoto', { memberId: 'm-nf' }),
    booking('bk-c', 'Dario Caparra', { isDepositPaid: true }),
  ],
};

const participantsBlock = (p: Page) => p.getByTestId('events-participants');
const panel = (p: Page, name: string) => p.getByRole('dialog', { name });

async function startOnPhoneWithThree(page: Page) {
  await startOnEvents(page, THREE);
  await page.setViewportSize(PHONE);
  await expect(participantsBlock(page).getByRole('button', { name: /^Bianca Allergica/ })).toBeVisible();
}

test.describe('Iscritti (telefono)', () => {
  test('la lista mostra allergie, senza foto e caparra versata', async ({ page }) => {
    await startOnPhoneWithThree(page);
    const list = participantsBlock(page);
    await expect(list.getByRole('button', { name: /^Bianca Allergica/ })).toContainText('Allergie');
    await expect(list.getByRole('button', { name: /^Carlo Senzafoto/ })).toContainText('No foto');
    await expect(list.getByRole('button', { name: /^Dario Caparra/ })).toContainText('Caparra versata');
    await expect(page.locator('[id^="btn-event-sync-card-"]')).toHaveCount(0);
  });

  test("la scheda dell'iscritto allergico mostra le allergie e \"Chiama\"", async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Bianca Allergica/ }).click();
    const card = panel(page, 'Bianca Allergica');
    await expect(card).toContainText('Arachidi');
    await expect(card.getByRole('link', { name: 'Chiama' })).toHaveAttribute('href', 'tel:+393331234567');
  });

  test('"Segna saldo pagato" propone la cassa; "Solo segna pagato" e la scheda dice "Saldo pagato"', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Dario Caparra/ }).click();
    const card = panel(page, 'Dario Caparra');
    await card.getByRole('button', { name: /Segna saldo pagato/ }).click();
    await page.getByRole('button', { name: 'Solo segna pagato' }).click({ timeout: 5_000 });
    await expect(card.getByRole('button', { name: /Saldo pagato/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('"Cambia quota o sconto" apre la finestra dello sconto', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Carlo Senzafoto/ }).click();
    await panel(page, 'Carlo Senzafoto').getByRole('button', { name: 'Cambia quota o sconto' }).click();
    await expect(page.getByRole('dialog', { name: 'Quota di Carlo Senzafoto' })).toBeVisible();
    // La finestra dev'essere usabile (non dietro la scheda): "Annulla" la chiude e la scheda torna.
    await page.getByRole('dialog', { name: 'Quota di Carlo Senzafoto' }).getByRole('button', { name: 'Annulla', exact: true }).click({ timeout: 5_000 });
    await expect(page.getByRole('dialog', { name: 'Quota di Carlo Senzafoto' })).toBeHidden();
    await expect(panel(page, 'Carlo Senzafoto')).toBeVisible();
  });

  test('dalla scheda la finestra della tessera si apre ed è usabile', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Carlo Senzafoto/ }).click();
    await panel(page, 'Carlo Senzafoto').getByRole('button', { name: /Vedi scheda socio|Inserisci o rinnova tessera/ }).click();
    await expect(page.locator('#btn-confirm-event-member-sync')).toBeVisible();
    await page.getByRole('dialog', { name: 'Tessera di Carlo Senzafoto' }).getByRole('button', { name: 'Annulla', exact: true }).click({ timeout: 5_000 });
    await expect(page.locator('#btn-confirm-event-member-sync')).toHaveCount(0);
    await expect(panel(page, 'Carlo Senzafoto')).toBeVisible();
  });

  test('con 60 iscritti e un nome lunghissimo la pagina non scorre in orizzontale', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, i) => booking(`bk-${i}`, i === 0 ? LONG_NAME : `Iscritto numero ${i + 1}`));
    await startOnEvents(page, { firstName: LONG_NAME, bookings: many });
    await page.setViewportSize(PHONE);
    await expect(participantsBlock(page)).toContainText('Iscritti (60)');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(PHONE.width);
  });

  test('accessibilità della lista e della scheda (axe)', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await expectNoAxeViolations(page, '[data-testid="events-participants"]');
    await participantsBlock(page).getByRole('button', { name: /^Bianca Allergica/ }).click();
    await expect(panel(page, 'Bianca Allergica')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Iscritti (computer)', () => {
  test('il menu delle azioni di ogni riga si vede senza scorrere la tabella', async ({ page }) => {
    await startOnEvents(page, THREE);
    // Si porta la tabella sullo schermo scorrendo solo la pagina: il pulsante dev'essere visibile senza
    // scorrere la tabella in orizzontale.
    // Ultima riga: il menu si apre sotto la tabella e non dev'essere tagliato dal suo riquadro.
    await participantsBlock(page).getByRole('button', { name: 'Dario Caparra', exact: true }).scrollIntoViewIfNeeded();
    const more = page.getByRole('button', { name: 'Altre azioni per Dario Caparra' });
    await expect(more).toBeInViewport({ ratio: 1 });
    await more.click();
    await expect(page.getByRole('menuitem', { name: 'Ritira iscrizione' })).toBeInViewport({ ratio: 1 });
  });

  test('accessibilità della tabella e della scheda (axe)', async ({ page }) => {
    await startOnEvents(page, THREE);
    await expect(participantsBlock(page).locator('table')).toBeVisible();
    await expectNoAxeViolations(page, '[data-testid="events-participants"]');
    await participantsBlock(page).getByRole('button', { name: 'Bianca Allergica', exact: true }).click();
    await expect(panel(page, 'Bianca Allergica')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

// --- Briefing e riepilogo economico (redesign 2b-1c) ------------------------------------------

const BRIEF = {
  members: [
    member('m-al', 'Bianca Allergica', { allergies: 'Arachidi', membershipCardNumber: 'T-1' }),
    member('m-nf', 'Carlo Senzafoto', { photoConsent: false, membershipCardNumber: 'T-2' }),
  ],
  bookings: [
    booking('bk-a', 'Bianca Allergica', { memberId: 'm-al' }),
    booking('bk-b', 'Carlo Senzafoto', { memberId: 'm-nf', isDepositPaid: true }),
    booking('bk-n', 'Nuovo Senzatessera'),
  ],
  transactions: [
    { id: 'tx-extra', date: '2027-04-10', category: 'Evento', income: 50, expense: null, method: 'Contanti',
      description: 'Contributo merenda', relatedEventId: 'ev-1' },
  ],
};

const briefingBlock = (p: Page) => p.getByTestId('events-briefing');
const summaryBlock = (p: Page) => p.getByTestId('events-summary');
const top = async (l: Locator) => (await l.boundingBox())!.y;

test.describe('Briefing e riepilogo (telefono)', () => {
  test('il briefing viene prima degli iscritti, il riepilogo dopo; i numeri si leggono subito', async ({ page }) => {
    await startOnEvents(page, BRIEF);
    await page.setViewportSize(PHONE);
    const brief = briefingBlock(page);
    await expect(brief).toContainText('3 confermati');
    await expect(brief).toContainText('Tessere da sistemare: 1');
    await expect(brief).toContainText('Allergie: 1');
    await expect(brief).toContainText('Senza consenso foto: 1');
    expect(await top(brief)).toBeLessThan(await top(participantsBlock(page)));
    expect(await top(participantsBlock(page))).toBeLessThan(await top(summaryBlock(page)));
  });

  test('"Mostra dettagli" apre le allergie; "Inserisci tessera" apre la finestra della tessera', async ({ page }) => {
    await startOnEvents(page, BRIEF);
    await page.setViewportSize(PHONE);
    const brief = briefingBlock(page);
    await expect(brief).not.toContainText('Arachidi');
    await brief.getByRole('button', { name: 'Mostra dettagli' }).click();
    await expect(brief).toContainText('Arachidi');
    await expect(brief).toContainText('Non fotografare');
    await brief.getByRole('button', { name: 'Inserisci tessera di Nuovo Senzatessera' }).click();
    await expect(page.locator('#btn-confirm-event-member-sync')).toBeVisible();
  });

  test('importi grandi e note lunghe non fanno scorrere la pagina in orizzontale', async ({ page }) => {
    const big = { totalPrice: 123456.78, depositAmount: 23456.78, balanceAmount: 100000, isDepositPaid: true, isBalancePaid: true };
    const longNote = 'https://moduli.example.org/' + 'x'.repeat(280);
    await startOnEvents(page, {
      members: [member('m-al', 'Bianca Allergica', { allergies: 'A'.repeat(300), membershipCardNumber: 'T-1' })],
      bookings: [booking('bk-a', 'Bianca Allergica', { memberId: 'm-al', notes: longNote, ...big })],
    });
    await page.setViewportSize(PHONE);
    await expect(summaryBlock(page)).toContainText('123.456,78');
    await briefingBlock(page).getByRole('button', { name: 'Mostra dettagli' }).click();
    await expect(briefingBlock(page)).toContainText('moduli.example.org');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(PHONE.width);
    // Il testo lungo va a capo dentro il briefing: niente di tagliato da un contenitore più esterno.
    for (const block of [briefingBlock(page), summaryBlock(page)]) {
      const overflow = await block.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test('accessibilità del briefing aperto e del riepilogo (axe)', async ({ page }) => {
    await startOnEvents(page, BRIEF);
    await page.setViewportSize(PHONE);
    await briefingBlock(page).getByRole('button', { name: 'Mostra dettagli' }).click();
    await expectNoAxeViolations(page, '[data-testid="events-briefing"]');
    await expectNoAxeViolations(page, '[data-testid="events-summary"]');
  });
});

test.describe('Briefing e riepilogo (computer)', () => {
  test('il riepilogo somma le quote pagate dei confermati e gli incassi collegati all\'evento', async ({ page }) => {
    await startOnEvents(page, BRIEF);
    // Caparra pagata di Carlo (30 €) + contributo collegato all'evento (50 €).
    await expect(summaryBlock(page).getByRole('definition').first()).toContainText(/80,00\s€/);
    await expect(summaryBlock(page)).toContainText('3 iscritti confermati');
  });

  test('accessibilità del briefing aperto e del riepilogo (axe)', async ({ page }) => {
    await startOnEvents(page, BRIEF);
    await briefingBlock(page).getByRole('button', { name: 'Mostra dettagli' }).click();
    await expectNoAxeViolations(page, '[data-testid="events-briefing"]');
    await expectNoAxeViolations(page, '[data-testid="events-summary"]');
  });
});

// --- Report economico (redesign 2b-1d) ---------------------------------------------------------

type DriveTx = { id: string; description: string; expense?: number; relatedEventId?: string; staffId?: string; category?: string };
const driveTxs = (p: Page): Promise<DriveTx[]> =>
  p.evaluate(() => JSON.parse((window as any).__drive.content).transactions || []);
const driveReserve = (p: Page): Promise<number | undefined> =>
  p.evaluate(() => (JSON.parse((window as any).__drive.content).events || []).find((e: { id: string }) => e.id === 'ev-1')?.customReserveFund);

const REPORT = {
  bookings: [booking('bk-r', 'Rita Report', { isDepositPaid: true, isBalancePaid: true })],
  staff: [{ id: 'st-1', name: 'Giulia Guida', role: 'Guida' }],
  transactions: [
    { id: 'tx-cost', date: '2027-04-10', category: 'Evento', income: null, expense: 30, method: 'Bonifico',
      description: 'Rifugio', relatedEventId: 'ev-1' },
    { id: 'tx-loose', date: '2027-04-02', category: 'Altro', income: null, expense: 12, method: 'Contanti',
      description: 'Gas cucina' },
  ],
};

const reportBlock = (p: Page) => p.getByTestId('events-report');
const part = (p: Page, title: string) =>
  reportBlock(p).locator('section').filter({ has: p.getByRole('heading', { level: 4, name: title }) });
const costs = (p: Page) => part(p, "Costi dell'evento");
const staffPart = (p: Page) => part(p, 'Compensi dello staff');
const toastWith = (p: Page, text: string) => p.getByRole('status').filter({ hasText: text });

test.describe('Report economico (computer)', () => {
  test('aggiungi un costo con la virgola: va in lista, nel riepilogo e in cassa sul Drive', async ({ page }) => {
    await startOnEvents(page, REPORT);
    await costs(page).getByLabel('Descrizione').fill('Cambusa');
    await costs(page).getByLabel('Importo (€)').fill('45,50');
    await costs(page).getByRole('button', { name: 'Aggiungi costo' }).click();
    await expect(costs(page)).toContainText('Cambusa');
    await expect(summaryBlock(page)).toContainText(/75,50\s€/);
    await expect
      .poll(async () => (await driveTxs(page)).find((t) => t.description.startsWith('Cambusa')), { timeout: 15_000 })
      .toMatchObject({ expense: 45.5, relatedEventId: 'ev-1' });
  });

  test('senza importo il costo non si salva e il campo dice perché', async ({ page }) => {
    await startOnEvents(page, REPORT);
    const before = (await driveTxs(page)).length;
    await costs(page).getByLabel('Descrizione').fill('Senza importo');
    await costs(page).getByRole('button', { name: 'Aggiungi costo' }).click();
    await expect(costs(page).getByText('Inserisci un importo maggiore di zero.')).toBeVisible();
    await expect(costs(page).getByLabel('Importo (€)')).toHaveAttribute('aria-invalid', 'true');
    await page.waitForTimeout(500);
    expect((await driveTxs(page)).length).toBe(before);
    await expect(costs(page).getByRole('listitem').filter({ hasText: 'Senza importo' })).toHaveCount(0);
  });

  test('collega una spesa già in cassa', async ({ page }) => {
    await startOnEvents(page, REPORT);
    await costs(page).getByLabel('Collega un costo già in cassa').selectOption('tx-loose');
    await costs(page).getByRole('button', { name: 'Collega', exact: true }).click();
    await expect(costs(page).getByRole('listitem').filter({ hasText: 'Gas cucina' })).toBeVisible();
  });

  test('"Elimina … dalla cassa" toglie il costo; Annulla lo rimette con lo stesso id', async ({ page }) => {
    await startOnEvents(page, REPORT);
    await costs(page).getByRole('button', { name: 'Elimina Rifugio dalla cassa' }).click();
    await expect(costs(page)).not.toContainText('Rifugio');
    await expect.poll(async () => (await driveTxs(page)).some((t) => t.id === 'tx-cost'), { timeout: 15_000 }).toBe(false);
    await toastWith(page, 'Rifugio eliminato dalla cassa').getByRole('button', { name: 'Annulla' }).click();
    await expect(costs(page)).toContainText('Rifugio');
    await expect.poll(async () => (await driveTxs(page)).some((t) => t.id === 'tx-cost'), { timeout: 15_000 }).toBe(true);
  });

  test('"Scollega … dall\'evento" lo lascia in cassa; Annulla lo ricollega', async ({ page }) => {
    await startOnEvents(page, REPORT);
    await costs(page).getByRole('button', { name: "Scollega Rifugio dall'evento" }).click();
    await expect(costs(page).getByRole('listitem').filter({ hasText: 'Rifugio' })).toHaveCount(0);
    // Resta in cassa, senza il collegamento all'evento.
    await expect
      .poll(async () => (await driveTxs(page)).find((t) => t.id === 'tx-cost')?.relatedEventId ?? 'nessuno', { timeout: 15_000 })
      .toBe('nessuno');
    expect((await driveTxs(page)).some((t) => t.id === 'tx-cost')).toBe(true);
    await toastWith(page, "Rifugio scollegato dall'evento").getByRole('button', { name: 'Annulla' }).click();
    await expect(costs(page).getByRole('listitem').filter({ hasText: 'Rifugio' })).toBeVisible();
    await expect
      .poll(async () => (await driveTxs(page)).find((t) => t.id === 'tx-cost')?.relatedEventId, { timeout: 15_000 })
      .toBe('ev-1');
  });

  test('fondo cassa: la quota si salva uscendo dal campo; "Usa il residuo" la porta al netto', async ({ page }) => {
    await startOnEvents(page, REPORT);
    const field = reportBlock(page).getByLabel('Quota per il fondo cassa (€)');
    await field.fill('20');
    await field.press('Tab');
    await expect.poll(() => driveReserve(page), { timeout: 15_000 }).toBe(20);
    // Incassato 100 € − costi 30 € = netto 70 €.
    await reportBlock(page).getByRole('button', { name: /Usa il residuo \(70,00\s€\)/ }).click();
    await expect.poll(() => driveReserve(page), { timeout: 15_000 }).toBe(70);
  });

  test('compenso a Giulia Guida (scheda «Compenso», pacchetto E-3): in lista e in cassa; eliminarlo ha Annulla', async ({ page }) => {
    await startOnEvents(page, REPORT);
    await staffPart(page).getByRole('button', { name: 'Registra compenso' }).click();
    const pay = page.getByRole('dialog', { name: 'Registra compenso' });
    await expect(pay.locator('#select-staff-pay-worker')).toHaveValue('st-1');
    await expect(pay.locator('#select-staff-pay-event')).toHaveValue('ev-1');
    // «Usa il resto»: incassato 100 € − costi 30 € = 70 € da dividere.
    await pay.getByRole('button', { name: /Usa il resto dell’evento \(70,00\s€\)/ }).click();
    await expect(pay.locator('#input-staff-pay-amount')).toHaveValue('70');
    await pay.locator('#input-staff-pay-amount').fill('80');
    await pay.locator('#btn-staff-pay-save').click();
    await expect(pay).toHaveCount(0);
    await expect(staffPart(page).getByRole('listitem').filter({ hasText: 'Giulia Guida' })).toBeVisible();
    await expect
      .poll(async () => (await driveTxs(page)).find((t) => t.staffId === 'st-1'), { timeout: 15_000 })
      .toMatchObject({ expense: 80, category: 'Staff', relatedEventId: 'ev-1', staffPaymentKind: 'compenso_sportivo' });
    await staffPart(page).getByRole('button', { name: 'Elimina il compenso di Giulia Guida' }).click();
    await expect(staffPart(page).getByRole('listitem')).toHaveCount(0);
    await toastWith(page, 'Compenso di Giulia Guida eliminato dalla cassa').getByRole('button', { name: 'Annulla' }).click();
    await expect(staffPart(page).getByRole('listitem').filter({ hasText: 'Giulia Guida' })).toBeVisible();
  });

  test('accessibilità del report (axe)', async ({ page }) => {
    await startOnEvents(page, REPORT);
    await expectNoAxeViolations(page, '[data-testid="events-report"]');
  });
});

test.describe('Report economico (telefono)', () => {
  test('descrizioni lunghe: nessuno scorrimento orizzontale e report che non sporge; axe', async ({ page }) => {
    const long = 'Noleggio pulmino andata e ritorno con autista per il trasferimento al rifugio ' + 'x'.repeat(60);
    await startOnEvents(page, {
      ...REPORT,
      transactions: [...REPORT.transactions, { ...REPORT.transactions[0], id: 'tx-long', description: long }],
    });
    await page.setViewportSize(PHONE);
    await expect(costs(page)).toContainText('Noleggio pulmino');
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(PHONE.width);
    const overflow = await reportBlock(page).evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, '[data-testid="events-report"]');
  });
});

// ---------------------------------------------------------------------------------------------
// Redesign 2b-1e — pannelli "Nuovo evento" / "Modifica evento" e "Aggiungi iscritto" (EVE-02, 03, 06).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const driveDb = (p: Page): Promise<any> => p.evaluate(() => JSON.parse((window as any).__drive.content));
const FORMS = {
  members: [member('m-anna', 'Anna Buono', { voucherBalance: 20 })],
};
const eventPanel = (p: Page, title = 'Nuovo evento') => p.getByRole('dialog', { name: title });
const bookingPanel = (p: Page) => p.getByRole('dialog', { name: 'Aggiungi iscritto' });
/** Patch C-1: il socio si cerca scrivendo e si sceglie dall'elenco dei suggerimenti. */
const pickMember = async (form: Locator, typed: string, option: RegExp) => {
  await form.getByRole('combobox', { name: 'Socio in anagrafica' }).fill(typed);
  await form.getByRole('option', { name: option }).click();
};

test.describe('Pannelli evento e iscrizione (computer)', () => {
  test('nuovo evento con la virgola: compare tra gli eventi e sul Drive', async ({ page }) => {
    await startOnEvents(page);
    await header(page).getByRole('button', { name: 'Nuovo evento' }).click();
    const form = eventPanel(page);
    await form.getByLabel("Nome dell'evento").fill('Campo di Pasqua');
    await form.getByLabel('Quota soci (€)').fill('130');
    await form.getByLabel('Quota non soci (€)').fill('150,50');
    await form.getByRole('button', { name: 'Crea evento' }).click();
    await expect(form).toBeHidden();
    await expect(toastWith(page, 'Evento "Campo di Pasqua" creato')).toBeVisible();
    await expect(chooser(page).getByRole('button', { name: /^Campo di Pasqua/ })).toBeVisible();
    await expect
      .poll(async () => (await driveDb(page)).events.find((e: { name: string }) => e.name === 'Campo di Pasqua'), { timeout: 15_000 })
      .toMatchObject({ memberPrice: 130, nonMemberPrice: 150.5, status: 'aperto' });
  });

  test('senza nome: errore sotto il campo, focus sul campo e nessun evento', async ({ page }) => {
    await startOnEvents(page);
    await header(page).getByRole('button', { name: 'Nuovo evento' }).click();
    const form = eventPanel(page);
    await form.getByRole('button', { name: 'Crea evento' }).click();
    await expect(form.getByText("Scrivi il nome dell'evento.")).toBeVisible();
    await expect(form.getByLabel("Nome dell'evento")).toBeFocused();
    await expect(form).toBeVisible();
    expect((await driveEvents(page)).length).toBe(2);
  });

  test('"Modifica evento" parte dai valori dell\'evento e salva la località', async ({ page }) => {
    await startOnEvents(page);
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Modifica evento' }).click();
    const form = eventPanel(page, 'Modifica evento');
    await expect(form.getByLabel("Nome dell'evento")).toHaveValue('Uscita al rifugio');
    await expect(form.getByLabel('Quota soci (€)')).toHaveValue('100');
    await form.getByLabel('Luogo').fill('Rifugio del lago');
    await form.getByRole('button', { name: 'Salva modifiche' }).click();
    await expect(toastWith(page, 'Evento "Uscita al rifugio" aggiornato')).toBeVisible();
    await expect
      .poll(async () => (await driveDb(page)).events.find((e: { id: string }) => e.id === 'ev-1')?.location, { timeout: 15_000 })
      .toBe('Rifugio del lago');
  });

  test('iscrizione di un socio con buono: buono scalato, caparra in cassa', async ({ page }) => {
    await startOnEvents(page, FORMS);
    await page.locator('#btn-events-add-participant').click();
    const form = bookingPanel(page);
    await expect(form).toContainText('Uscita al rifugio');
    await pickMember(form, 'anna', /Anna Buono/);
    await expect(form.getByLabel('Nome del partecipante')).toHaveValue('Anna Buono');
    await expect(form.getByText(/Disponibile 20,00\s€/)).toBeVisible();
    await form.getByLabel('Buono regalo da usare (€)').fill('20');
    await expect(form.getByText(/Da pagare 80,00\s€/)).toBeVisible();
    await expect(form.getByLabel('Caparra (€)')).toHaveValue('50');
    await expect(form.getByLabel('Saldo (€)')).toHaveValue('30');
    await form.getByRole('button', { name: 'Conferma iscrizione' }).click();
    await expect(form).toBeHidden();
    await expect(toastWith(page, 'Iscrizione di Anna Buono registrata')).toBeVisible();
    await expect(page.getByTestId('events-participants')).toContainText('Anna Buono');
    await expect
      .poll(async () => (await driveDb(page)).bookings.find((b: { childName: string }) => b.childName === 'Anna Buono'), { timeout: 15_000 })
      .toMatchObject({ memberId: 'm-anna', voucherApplied: 20, depositAmount: 50, balanceAmount: 30, isDepositPaid: true });
    const db = await driveDb(page);
    const bk = db.bookings.find((b: { childName: string }) => b.childName === 'Anna Buono');
    // Pacchetto E-2: il vecchio «Buono spesa» è diventato un buono «Credito precedente», usato per l'iscrizione.
    expect(db.members.find((m: { id: string }) => m.id === 'm-anna').voucherBalance).toBeUndefined();
    const legacy = db.giftVouchers.find((v: { id: string }) => v.id === 'gv-legacy-m-anna');
    expect(legacy).toMatchObject({ amount: 20, beneficiaryMemberId: 'm-anna', legacy: true });
    expect(legacy.uses).toMatchObject([{ amount: 20, bookingId: bk.id }]);
    expect(db.transactions.filter((t: { bookingId?: string }) => t.bookingId === bk.id)).toMatchObject([{ income: 50, relatedEventId: 'ev-1' }]);
  });

  test('buono oltre il disponibile: errore e nessuna iscrizione', async ({ page }) => {
    await startOnEvents(page, FORMS);
    await page.locator('#btn-events-add-participant').click();
    const form = bookingPanel(page);
    await pickMember(form, 'anna', /Anna Buono/);
    await form.getByLabel('Buono regalo da usare (€)').fill('30');
    await form.getByRole('button', { name: 'Conferma iscrizione' }).click();
    await expect(form.getByText('Non puoi usare più del credito dei buoni regalo del socio.')).toBeVisible();
    expect((await driveDb(page)).bookings.length).toBe(1);
  });

  test('nuovo partecipante con "Aggiungi anche in anagrafica soci": nuovo socio collegato', async ({ page }) => {
    await startOnEvents(page);
    await page.locator('#btn-events-add-participant').click();
    const form = bookingPanel(page);
    await form.getByLabel('Nome del partecipante').fill('Bruno Nuovo');
    await form.getByLabel('Genitore').fill('Carla Nuovo');
    await expect(form.getByLabel('Aggiungi anche in anagrafica soci')).toBeChecked();
    await form.getByRole('button', { name: 'Conferma iscrizione' }).click();
    await expect(form).toBeHidden();
    await expect
      .poll(async () => {
        const db = await driveDb(page);
        const m = db.members.find((x: { childName: string }) => x.childName === 'Bruno Nuovo');
        const b = db.bookings.find((x: { childName: string }) => x.childName === 'Bruno Nuovo');
        return m && b ? b.memberId === m.id && m.parentName === 'Carla Nuovo' : false;
      }, { timeout: 15_000 })
      .toBe(true);
  });

  test('Esc chiude senza salvare', async ({ page }) => {
    await startOnEvents(page);
    await page.locator('#btn-events-add-participant').click();
    const form = bookingPanel(page);
    await form.getByLabel('Nome del partecipante').fill('Da non salvare');
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
    await page.waitForTimeout(500);
    expect((await driveDb(page)).bookings.map((b: { childName: string }) => b.childName)).toEqual(['Zeno Prova']);
    await page.locator('#btn-events-add-participant').click();
    await expect(bookingPanel(page).getByLabel('Nome del partecipante')).toHaveValue('');
  });

  test('accessibilità dei due pannelli (axe)', async ({ page }) => {
    await startOnEvents(page, FORMS);
    await header(page).getByRole('button', { name: 'Nuovo evento' }).click();
    await expect(eventPanel(page)).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
    await page.keyboard.press('Escape');
    await page.locator('#btn-events-add-participant').click();
    await pickMember(bookingPanel(page), 'anna', /Anna Buono/);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Pannelli evento e iscrizione (telefono)', () => {
  test('nome evento lungo e 250 soci: niente scorrimento orizzontale, pannelli che non sporgono; axe', async ({ page }) => {
    await startOnEvents(page, { ...FORMS, firstName: LONG_NAME });
    await page.setViewportSize(PHONE);
    await page.locator('#btn-events-add-participant').click();
    const form = bookingPanel(page);
    await expect(form).toContainText(LONG_NAME);
    // Patch C-1: con 250 soci si cerca scrivendo; l'elenco dei suggerimenti aperto non deve sporgere.
    await form.getByRole('combobox', { name: 'Socio in anagrafica' }).fill('socio');
    await expect(form.getByRole('listbox', { name: 'Soci trovati' }).getByRole('option')).toHaveCount(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
    expect(await form.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(PHONE.width);
    const overflow = await form.evaluate((el) =>
      Math.max(...[el, ...el.querySelectorAll('div, form, section')].map((n) => n.scrollWidth - n.clientWidth)),
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page, 'dialog[open]');
    // Il primo Esc chiude i suggerimenti, il secondo la finestra.
    await page.keyboard.press('Escape');
    await expect(form.getByRole('listbox', { name: 'Soci trovati' })).toBeHidden();
    await expect(form).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
    await header(page).getByRole('button', { name: 'Altro' }).click();
    await page.getByRole('menuitem', { name: 'Modifica evento' }).click();
    await expect(eventPanel(page, 'Modifica evento').getByLabel("Nome dell'evento")).toHaveValue(LONG_NAME);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

// Redesign 2b-1f — tessera dall'iscrizione, quota e buono, registra in cassa, omonimi (EVE-24, 25, 27, 32).

const LONG_CHILD = 'Maria Benedetta Antonietta Giovanna Francesca Lucrezia Margherita della Rovere di Montefeltro';
const DOUBLE = {
  members: [
    member('m-d1', 'Anna Doppia', { parentName: 'Paola Prima', birthDate: '2016-03-10', membershipCardNumber: 'T-1' }),
    member('m-d2', 'Anna Doppia', { parentName: 'Bea Seconda', birthDate: '2018-07-01', membershipCardNumber: 'T-2' }),
  ],
};
const openCard = async (p: Page, name: string) => {
  await participantsBlock(p).getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  return panel(p, name);
};

test.describe('Tessera, quota, cassa e omonimi (computer)', () => {
  test('tessera per un iscritto nuovo con quota "20,5": socio, iscrizione collegata e incasso in cassa', async ({ page }) => {
    await startOnEvents(page);
    await page.locator('#btn-event-sync-card-bk-1').click();
    const form = panel(page, 'Tessera di Zeno Prova');
    await expect(form).toContainText('Non è ancora in anagrafica');
    await form.getByLabel('Quota tessera (€)').fill('20,5');
    await form.getByLabel("Data dell'incasso").fill('2027-04-03');
    await form.locator('#btn-confirm-event-member-sync').click();
    await expect(form).toBeHidden();
    await expect(toastWith(page, 'Zeno Prova aggiunto ai soci')).toBeVisible();
    await expect
      .poll(async () => {
        const db = await driveDb(page);
        const m = db.members.find((x: { childName: string }) => x.childName === 'Zeno Prova');
        const b = db.bookings.find((x: { id: string }) => x.id === 'bk-1');
        const tx = db.transactions.find((x: { bookingId?: string; category: string }) => x.bookingId === 'bk-1' && x.category === 'Tessere');
        return m && b.memberId === m.id && tx ? { income: tx.income, date: tx.date, memberId: tx.memberId === m.id } : null;
      }, { timeout: 15_000 })
      .toEqual({ income: 20.5, date: '2027-04-03', memberId: true });
  });

  test('quota: sconto fisso 20 e dicitura nuova → dovuto 80 e dicitura salvata', async ({ page }) => {
    await startOnEvents(page);
    const card = await openCard(page, 'Zeno Prova');
    await card.getByRole('button', { name: 'Cambia quota o sconto' }).click();
    const form = panel(page, 'Quota di Zeno Prova');
    await form.getByLabel('Sconto').selectOption('fixed');
    await form.getByLabel('Sconto (€)').fill('20');
    await form.getByLabel('Dicitura in ricevuta').fill('Contributo Comune');
    await expect(form.getByText(/Da pagare 80,00\s€/)).toBeVisible();
    await form.getByRole('button', { name: 'Salva quota' }).click();
    await expect(form).toBeHidden();
    await expect(toastWith(page, 'Quota di Zeno Prova aggiornata')).toBeVisible();
    await expect(card).toBeVisible();
    await expect
      .poll(async () => (await driveDb(page)).bookings.find((b: { id: string }) => b.id === 'bk-1'), { timeout: 15_000 })
      .toMatchObject({ totalPrice: 80, balanceAmount: 80, discountType: 'fixed', discountAmount: 20, discountLabel: 'Contributo Comune' });
    expect((await driveDb(page)).profile.savedDiscountLabels).toContain('Contributo Comune');
  });

  test('quota: buono oltre il disponibile (credito 20 + 5 già usati) → errore e niente salvataggio', async ({ page }) => {
    await startOnEvents(page, {
      members: [member('m-anna', 'Anna Buono', { voucherBalance: 20 })],
      bookings: [booking('bk-v', 'Anna Buono', { memberId: 'm-anna', voucherApplied: 5, totalPrice: 95 })],
    });
    const card = await openCard(page, 'Anna Buono');
    await card.getByRole('button', { name: 'Cambia quota o sconto' }).click();
    const form = panel(page, 'Quota di Anna Buono');
    await expect(form.getByText(/Disponibile 25,00\s€/)).toBeVisible();
    await form.getByLabel('Buono regalo (€)').fill('26');
    await form.getByRole('button', { name: 'Salva quota' }).click();
    await expect(form.getByText('Non puoi usare più del credito dei buoni regalo del socio.')).toBeVisible();
    await expect(form.getByLabel('Buono regalo (€)')).toBeFocused();
    await page.waitForTimeout(500);
    expect((await driveDb(page)).bookings[0].voucherApplied).toBe(5);
  });

  test('"Segna caparra pagata" → "Registra in cassa" con un\'altra data e un altro canale', async ({ page }) => {
    await startOnEvents(page, THREE);
    const card = await openCard(page, 'Carlo Senzafoto');
    await card.getByRole('button', { name: /Segna caparra pagata/ }).click();
    const ask = page.getByRole('dialog', { name: 'Registrare la caparra in cassa?' });
    await expect(ask).toContainText('Carlo Senzafoto');
    await expect(ask.getByRole('button', { name: 'Solo segna pagato' })).toBeFocused();
    await ask.getByLabel('Data del movimento').fill('2027-04-20');
    await ask.getByLabel('Canale').selectOption('Contanti');
    await ask.getByRole('button', { name: 'Registra in cassa' }).click();
    await expect(ask).toBeHidden();
    await expect(toastWith(page, 'registrato in cassa')).toBeVisible();
    await expect
      .poll(async () => (await driveDb(page)).transactions.find((x: { bookingId?: string }) => x.bookingId === 'bk-b'), { timeout: 15_000 })
      .toMatchObject({ income: 30, date: '2027-04-20', method: 'Contanti', category: 'Evento', description: 'Caparra Uscita al rifugio - Carlo Senzafoto' });
  });

  test('omonimi: importa un iscritto con due soci omonimi e collega il secondo', async ({ page }) => {
    await startOnEvents(page, DOUBLE);
    const csv = 'Nome,Genitore,Email,Telefono,Confermato,Caparra,Caparra pagata,Saldo,Saldo pagato,Metodo,Note\nAnna Doppia,,,,SI,30,NO,70,NO,Bonifico,\n';
    await header(page).locator('input[type="file"]').setInputFiles({ name: 'iscritti.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    const ask = page.getByRole('dialog', { name: 'Più soci si chiamano Anna Doppia' });
    await expect(ask).toContainText('genitore Paola Prima');
    await expect(ask).toContainText('genitore Bea Seconda');
    await expectNoAxeViolations(page, 'dialog[open]');
    await ask.getByRole('button', { name: 'Collega Anna Doppia' }).nth(1).click();
    await expect(ask).toBeHidden();
    await expect
      .poll(async () => (await driveDb(page)).bookings.find((b: { childName: string }) => b.childName === 'Anna Doppia'), { timeout: 15_000 })
      .toMatchObject({ memberId: 'm-d2', parentName: 'Bea Seconda' });
  });

  test('omonimi: Esc sul primo di due lascia non collegato e mostra il secondo ("2 di 2")', async ({ page }) => {
    await startOnEvents(page, DOUBLE);
    const row = 'Anna Doppia,,,,SI,30,NO,70,NO,Bonifico,\n';
    const csv = 'Nome,Genitore,Email,Telefono,Confermato,Caparra,Caparra pagata,Saldo,Saldo pagato,Metodo,Note\n' + row + row;
    await header(page).locator('input[type="file"]').setInputFiles({ name: 'iscritti.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    const ask = page.getByRole('dialog', { name: 'Più soci si chiamano Anna Doppia' });
    await expect(ask).toContainText('1 di 2');
    await page.keyboard.press('Escape');
    await expect(ask).toContainText('2 di 2');
    await ask.getByRole('button', { name: 'Collega Anna Doppia' }).first().click();
    await expect(ask).toBeHidden();
    await expect
      .poll(async () => (await driveDb(page)).bookings.filter((b: { childName: string }) => b.childName === 'Anna Doppia').map((b: { memberId?: string }) => b.memberId ?? 'nessuno').sort(), { timeout: 15_000 })
      .toEqual(['m-d1', 'nessuno']);
  });

  test('accessibilità di tessera e cassa (axe)', async ({ page }) => {
    await startOnEvents(page, THREE);
    await page.locator('#btn-event-sync-card-bk-c').click();
    await expect(panel(page, 'Tessera di Dario Caparra')).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
    await page.keyboard.press('Escape');
    const card = await openCard(page, 'Carlo Senzafoto');
    await card.getByRole('button', { name: /Segna saldo pagato/ }).click();
    await expect(page.getByRole('dialog', { name: 'Registrare il saldo in cassa?' })).toBeVisible();
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

test.describe('Tessera e quota (telefono)', () => {
  test('dalla scheda: Esc chiude solo la quota e si torna alla scheda; nome lunghissimo senza scorrimento; axe', async ({ page }) => {
    await startOnEvents(page, { bookings: [booking('bk-l', LONG_CHILD)] });
    await page.setViewportSize(PHONE);
    const card = await openCard(page, LONG_CHILD);
    await card.getByRole('button', { name: 'Cambia quota o sconto' }).click();
    const form = panel(page, `Quota di ${LONG_CHILD}`);
    await expect(form).toBeVisible();
    const fits = async (l: Locator) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
      expect(await l.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(PHONE.width);
      const overflow = await l.evaluate((el) =>
        Math.max(...[el, ...el.querySelectorAll('div, form, section, h2')].map((n) => n.scrollWidth - n.clientWidth)),
      );
      expect(overflow).toBeLessThanOrEqual(0);
    };
    await fits(form);
    await expectNoAxeViolations(page, 'dialog[open]');
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: /Vedi scheda socio|Inserisci o rinnova tessera/ }).click();
    const tessera = panel(page, `Tessera di ${LONG_CHILD}`);
    await expect(tessera.getByLabel('Nome e cognome')).toHaveValue(LONG_CHILD);
    await fits(tessera);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

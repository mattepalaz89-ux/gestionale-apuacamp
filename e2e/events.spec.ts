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
}

/** Apre l'app con N eventi (il primo con un iscritto) e va in Eventi. */
async function startOnEvents(
  page: Page,
  { events = 2, firstName = 'Uscita al rifugio', withForm = false, linkedTransactions = 0, bookings, members = [], transactions = [] }: SeedOptions = {},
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
      )}, ...${JSON.stringify(transactions)}];`,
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
    await expect(page.locator('form').filter({ hasText: /Crea Evento/ })).toBeVisible();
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

  test('"Segna saldo pagato" propone la cassa; "No, solo stato iscrizione" e la scheda dice "Saldo pagato"', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Dario Caparra/ }).click();
    const card = panel(page, 'Dario Caparra');
    await card.getByRole('button', { name: /Segna saldo pagato/ }).click();
    await page.getByRole('button', { name: 'No, solo stato iscrizione' }).click({ timeout: 5_000 });
    await expect(card.getByRole('button', { name: /Saldo pagato/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('"Cambia quota o sconto" apre la finestra dello sconto', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Carlo Senzafoto/ }).click();
    await panel(page, 'Carlo Senzafoto').getByRole('button', { name: 'Cambia quota o sconto' }).click();
    await expect(page.getByText('Sconto Evento & Buono Spesa')).toBeVisible();
    // La finestra dev'essere usabile (non dietro la scheda): "Annulla" la chiude e la scheda torna.
    await page.getByRole('button', { name: 'Annulla', exact: true }).click({ timeout: 5_000 });
    await expect(page.getByText('Sconto Evento & Buono Spesa')).toBeHidden();
    await expect(panel(page, 'Carlo Senzafoto')).toBeVisible();
  });

  test('dalla scheda la finestra della tessera si apre ed è usabile', async ({ page }) => {
    await startOnPhoneWithThree(page);
    await participantsBlock(page).getByRole('button', { name: /^Carlo Senzafoto/ }).click();
    await panel(page, 'Carlo Senzafoto').getByRole('button', { name: /Vedi scheda socio|Inserisci o rinnova tessera/ }).click();
    await expect(page.locator('#btn-confirm-event-member-sync')).toBeVisible();
    await page.getByRole('button', { name: 'Annulla', exact: true }).click({ timeout: 5_000 });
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

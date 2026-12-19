// Pacchetto D-7: finestra di emissione di ricevute, preventivi e solleciti, e tessera digitale, sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { driveReceipts, login, openApp, openFirstMemberReceipt, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const YEAR = new Date().getFullYear();
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const driveProfile = async (p: Page) => (await drive(p)).profile;
const driveMember = async (p: Page, name: string) =>
  (await drive(p)).members.find((m: any) => m.childName === name);
const panel = (p: Page) => p.getByRole('dialog');
/** Pacchetto E-2: credito del socio = residuo dei suoi buoni regalo (qui il «Credito precedente»). */
const driveCredit = async (p: Page, name: string) => {
  const db = await drive(p);
  const m = db.members.find((x: any) => x.childName === name);
  return (db.giftVouchers || [])
    .filter((v: any) => v.beneficiaryMemberId === m.id && v.status === 'attivo')
    .reduce((sum: number, v: any) => sum + v.amount - v.uses.reduce((u: number, x: any) => u + x.amount, 0), 0);
};

async function expectNoAxeViolations(page: Page, selector: string) {
  const results = await new AxeBuilder({ page })
    .include(selector)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    // Il documento imita il PDF stampato: colori e misure sono quelli della ricevuta.
    .exclude('#printable-receipt')
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => {
    const body = document.querySelector('dialog[open] .overflow-y-auto') as HTMLElement | null;
    return Math.max(
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      body ? body.scrollWidth - body.clientWidth : 0,
    );
  });
  expect(overflow).toBeLessThanOrEqual(0);
}

/** L'altro dispositivo salva su Drive: modifica il database e ne aumenta la versione. */
async function otherDeviceSaves(p: Page, patch: (db: any) => void) {
  await setDriveDb(p, patch);
  await p.evaluate(() => {
    const w = window as any;
    const db = JSON.parse(w.__drive.content);
    db.version = (db.version || 1) + 1;
    w.__drive.content = JSON.stringify(db);
    w.__drive.version++;
  });
}

async function startReceipt(page: Page, seed?: (db: any) => void) {
  await openApp(page);
  if (seed) await setDriveDb(page, seed);
  await login(page);
  await waitDriveLoaded(page);
  await openFirstMemberReceipt(page);
}

test.describe('Finestra di emissione (computer)', () => {
  test('numero già usato: «Scarica PDF» non emette finché non si sceglie; «Usa il N° libero» registra il numero giusto', async ({
    page,
  }) => {
    await startReceipt(page, (db) => {
      db.receipts = [
        {
          id: 'rc-1',
          year: new Date().getFullYear(),
          progressive: 1,
          number: `1/${new Date().getFullYear()}`,
          issueDate: `${new Date().getFullYear()}-01-10`,
          status: 'emessa',
          payerName: 'Altro Genitore',
          description: 'Quota',
          amount: 50,
          paymentMethod: 'Bonifico',
        },
      ];
    });
    const number = page.locator('#input-receipt-number');
    await expect(number).toHaveValue(`2/${YEAR}`);
    await expect(page.getByTestId('receipt-issue-status')).toContainText('Il numero si registra quando scarichi il PDF');
    await number.fill(`1/${YEAR}`);
    await page.locator('#btn-receipt-download').click();
    const notice = page.getByTestId('receipt-duplicate-notice');
    await expect(notice).toContainText(`Il N° 1/${YEAR} è già usato nel ${YEAR}`);
    await expect(notice).toContainText('Altro Genitore');
    expect(await driveReceipts(page)).toHaveLength(1);

    await notice.getByRole('button', { name: `Usa il N° libero 2/${YEAR}` }).click();
    await expect(number).toHaveValue(`2/${YEAR}`);
    const download = page.waitForEvent('download');
    await page.locator('#btn-receipt-download').click();
    await download;
    await expect(toast(page, `Ricevuta N° 2/${YEAR} registrata e scaricata.`)).toBeVisible();
    await expect.poll(async () => (await driveReceipts(page)).length, { timeout: 15_000 }).toBe(2);
    await expect(page.getByTestId('receipt-issue-status')).toContainText(`Già nel registro: N° 2/${YEAR}`);
  });

  test('voci, sconto e anteprima: «Aggiungi una voce», «Includi», sconto fisso', async ({ page }) => {
    await startReceipt(page);
    const total = page.getByTestId('receipt-lines-total');
    await expect(total).toHaveText('Totale voci 15,00 € · da pagare 15,00 €');
    await page.getByRole('button', { name: 'Aggiungi una voce' }).click();
    await page.getByRole('menuitem', { name: 'Voce libera' }).click();
    await expect(total).toHaveText('Totale voci 40,00 € · da pagare 40,00 €');
    await expect(page.locator('#printable-receipt')).toContainText('Contributo Attività Istituzionale');

    await page.getByTestId('receipt-line-0').getByLabel('Includi').uncheck();
    await expect(total).toHaveText('Totale voci 25,00 € · da pagare 25,00 €');
    await page.getByTestId('receipt-line-0').getByLabel('Includi').check();

    await page.locator('#select-receipt-discount-type').selectOption('fixed');
    await page.locator('#input-receipt-discount-value').fill('5');
    await page.locator('#input-receipt-discount-label').fill('Riduzione prova');
    await expect(total).toHaveText('Totale voci 40,00 € · da pagare 35,00 €');
    await page.locator('#input-receipt-discount-label').blur();
    await expect
      .poll(async () => (await driveProfile(page)).savedDiscountLabels || [], { timeout: 15_000 })
      .toContain('Riduzione prova');

    await page.getByRole('button', { name: 'Togli «Contributo Attività Istituzionale»' }).click();
    await expect(total).toHaveText('Totale voci 15,00 € · da pagare 10,00 €');
    await expect(page.locator('#printable-receipt')).not.toContainText('Contributo Attività Istituzionale');
  });

  test('buono: «Scala dal credito del socio» toglie il buono dal credito; «Annulla» lo rimette', async ({ page }) => {
    await startReceipt(page, (db) => {
      db.members.find((m: any) => m.childName === 'Socio 0').voucherBalance = 30;
    });
    await expect(page.locator('#btn-receipt-scale-voucher')).toHaveCount(0);
    await page.getByRole('button', { name: 'Usa il credito (30,00 €)' }).click();
    await expect(page.locator('#input-receipt-voucher')).toHaveValue('15');
    await page.locator('#input-receipt-voucher').fill('10');
    await page.locator('#btn-receipt-scale-voucher').click();
    await expect.poll(async () => driveCredit(page, 'Socio 0'), { timeout: 15_000 }).toBe(20);
    await otherDeviceSaves(page, (db) => {
      db.members.find((m: any) => m.childName === 'Socio 0').parentPhone = '3330000000';
    });
    await toast(page, 'Buono di 10,00 € scalato dal credito di Socio 0. Restano 20,00 €.')
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect.poll(async () => driveCredit(page, 'Socio 0'), { timeout: 15_000 }).toBe(30);
    expect((await driveMember(page, 'Socio 0')).parentPhone).toBe('3330000000');
  });

  test('personalizza: il modello del documento si cambia subito con «Annulla»; «Salva come modello» salva solo ciò che è cambiato', async ({
    page,
  }) => {
    await startReceipt(page, (db) => {
      db.profile.receiptConfig = { footerText: 'Nota di partenza' };
    });
    await page.locator('#btn-receipt-customize').click();
    await expect(page.locator('#btn-receipt-save-as-default')).toHaveCount(0);
    await page.locator('#btn-receipt-issue-layout-minimalist').click();
    await expect(page.locator('#printable-receipt')).toHaveAttribute('data-layout-template', 'minimalist');
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig?.layoutTemplate, { timeout: 15_000 })
      .toBe('minimalist');
    await toast(page, /in uso/).getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig?.layoutTemplate, { timeout: 15_000 })
      .toBe('standard');
    await expect(page.locator('#printable-receipt')).toHaveAttribute('data-layout-template', 'standard');

    await page.getByLabel('Descrizione sotto la causale').fill('Corso di nuoto');
    await expect(page.locator('#printable-receipt')).toContainText('Corso di nuoto');
    await otherDeviceSaves(page, (db) => {
      db.profile.receiptConfig = { ...db.profile.receiptConfig, footerText: 'Nota scritta altrove' };
    });
    await page.locator('#btn-receipt-save-as-default').click();
    await expect
      .poll(async () => (await driveProfile(page)).receiptConfig.activityDescriptionSubtext, { timeout: 15_000 })
      .toBe('Corso di nuoto');
    expect((await driveProfile(page)).receiptConfig.footerText).toBe('Nota scritta altrove');
  });

  test('email: modello, «Salva nel modello» con «Annulla», invio con Gmail che registra la ricevuta', async ({ page }) => {
    await startReceipt(page);
    await page.locator('#btn-receipt-email-open').click();
    await expect(page.locator('#input-receipt-email-to')).not.toHaveValue('');
    await expect(page.locator('#select-receipt-email-template')).toHaveValue('ricevuta_tessera');
    const subject = page.locator('#input-receipt-email-subject');
    await subject.fill('Oggetto di prova');
    await page.getByRole('button', { name: 'Salva nel modello' }).click();
    await expect
      .poll(async () => (await driveProfile(page)).emailTemplates?.ricevuta_tessera?.subjectTemplate, { timeout: 15_000 })
      .toBe('Oggetto di prova');
    await toast(page, /aggiornato per i prossimi invii/).getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => (await driveProfile(page)).emailTemplates?.ricevuta_tessera?.subjectTemplate, { timeout: 15_000 })
      .not.toBe('Oggetto di prova');

    await page.locator('#btn-receipt-email-send').click();
    await expect(toast(page, /Email inviata a .* con il PDF\. Ricevuta N° 1\//)).toBeVisible({ timeout: 15_000 });
    const gmail = await page.evaluate(() => (window as any).__drive.gmail || []);
    expect(gmail).toHaveLength(1);
    expect(gmail[0].subject).toBe('Oggetto di prova');
    await expect.poll(async () => (await driveReceipts(page)).length, { timeout: 15_000 }).toBe(1);
  });

  test('stampa: si stampa solo il documento; accessibilità della finestra', async ({ page }) => {
    await startReceipt(page);
    await expectNoAxeViolations(page, 'dialog[open]');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#printable-receipt')).toBeVisible();
    await expect(page.locator('#input-receipt-number')).toBeHidden();
    await expect(page.locator('#btn-receipt-download')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Ricevuta per Socio 0' })).toBeHidden();
  });
});

test.describe('Finestra di emissione (telefono)', () => {
  test('nessuno scorrimento orizzontale, anche con il documento; azioni in fondo su una riga', async ({ page }) => {
    await startReceipt(page);
    await page.setViewportSize(PHONE);
    await expectNoHorizontalScroll(page);
    const download = await page.locator('#btn-receipt-download').boundingBox();
    const more = await panel(page).getByRole('button', { name: 'Altre azioni', exact: true }).boundingBox();
    expect(download && more && Math.abs(download.y - more.y)).toBeLessThan(4);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Tessera digitale

async function startOnMembersPage(page: Page) {
  await openApp(page);
  await login(page);
  await waitDriveLoaded(page);
  await page.getByRole('button', { name: /^Soci \d+$/ }).click();
}

/** Apre la tessera digitale del primo socio dell'elenco; restituisce il suo nome. */
async function openFirstMemberCard(page: Page): Promise<string> {
  const more = page.getByRole('button', { name: /^Altre azioni per / }).first();
  const name = ((await more.getAttribute('aria-label')) || '').replace('Altre azioni per ', '');
  await more.click();
  await page.getByRole('menuitem', { name: 'Tessera digitale' }).click();
  await expect(panel(page).getByRole('heading', { name: 'Tessera digitale' })).toBeVisible();
  return name;
}

test.describe('Tessera digitale (computer)', () => {
  test('tessera del socio: «Salva nella scheda del socio» con «Annulla», scarica PDF e PNG, email e WhatsApp', async ({
    page,
  }) => {
    await startOnMembersPage(page);
    const name = await openFirstMemberCard(page);
    await expect(page.locator('#btn-digital-card-mode-card')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#input-digital-card-member')).toHaveValue(new RegExp(`^${name} `));
    const before = await driveMember(page, name);
    // La scadenza si legge come 10/09/2027, anche se nel database è in formato ISO.
    const shownExpiry = await page.locator('#input-digital-card-expiry').inputValue();
    expect(shownExpiry).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    const isoOf = (d: string) => d.split('/').reverse().join('-');

    await expect(page.locator('#btn-digital-card-save-member')).toHaveCount(0);
    await page.locator('#input-digital-card-number').fill('TD-999');
    await page.locator('#input-digital-card-expiry').fill('31/08/2099');
    await page.locator('#btn-digital-card-save-member').click();
    await expect(toast(page, `Numero e scadenza salvati nella scheda di ${name}`)).toBeVisible();
    await expect.poll(async () => (await driveMember(page, name)).membershipCardNumber).toBe('TD-999');
    expect((await driveMember(page, name)).expiryDate).toBe('2099-08-31');
    await expect(page.locator('#btn-digital-card-save-member')).toHaveCount(0);

    await toast(page, 'Numero e scadenza salvati').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveMember(page, name)).membershipCardNumber).toBe(before.membershipCardNumber);
    expect((await driveMember(page, name)).expiryDate).toBe(isoOf(shownExpiry));

    // La tessera mostra il numero scritto qui anche senza salvarlo.
    await expect(page.locator('#digital-card-live-preview')).toContainText('TD-999');

    const pdf = page.waitForEvent('download');
    await page.locator('#btn-download-digital-card-pdf').click();
    const activeYear = (await driveProfile(page)).activeYear;
    expect((await pdf).suggestedFilename()).toBe(
      `Tessera_Digitale_${name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${activeYear}.pdf`,
    );
    await expect(toast(page, `Tessera di ${name} scaricata in PDF`)).toBeVisible();
    const png = page.waitForEvent('download');
    await page.locator('#btn-download-digital-card-png').click();
    expect((await png).suggestedFilename()).toMatch(/^Tessera_Digitale_.*\.png$/);

    const email = await page.locator('#btn-digital-card-email').getAttribute('href');
    expect(email).toMatch(new RegExp(`^mailto:${encodeURIComponent(before.parentEmail)}\\?subject=`));
    expect(decodeURIComponent(email || '')).toContain('• Numero Tessera: TD-999');
    expect(decodeURIComponent(email || '')).toContain('• Validità / Scadenza: 31/08/2099');
    await expect(page.locator('#btn-digital-card-whatsapp')).toHaveAttribute('href', /^https:\/\/wa\.me\/39\d+\?text=/);
    await expect(page.locator('#btn-digital-card-whatsapp')).toHaveAttribute('target', '_blank');

    await expectNoAxeViolations(page, 'dialog[open]');
  });

  test('modello della tessera: disposizione, stemma e nomi con «Annulla»; clic sulla tessera per spostare; poi un socio', async ({
    page,
  }) => {
    await startOnMembersPage(page);
    await page.getByTestId('members-header').getByRole('button', { name: 'Altro' }).click();
    await page.locator('#btn-open-digital-card-designer').click();
    await expect(page.locator('#btn-digital-card-mode-design')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#tab-card-positions')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#btn-download-digital-card-pdf')).toHaveCount(0);

    // Disposizione pronta, con «Annulla» che rimette le posizioni di prima.
    const fieldsBefore = JSON.stringify((await driveProfile(page)).digitalCardConfig?.fields ?? null);
    await page.locator('#btn-card-preset-bottom_strip').click();
    await expect(toast(page, 'Disposizione «Fascia Inferiore (Per Sfondo PDF/Foto)» applicata')).toBeVisible();
    await expect
      .poll(async () => JSON.stringify((await driveProfile(page)).digitalCardConfig?.fields ?? null))
      .not.toBe(fieldsBefore);
    const presetFields = JSON.stringify((await driveProfile(page)).digitalCardConfig.fields);
    await toast(page, 'Disposizione').getByRole('button', { name: 'Annulla' }).click();
    await expect
      .poll(async () => JSON.stringify((await driveProfile(page)).digitalCardConfig?.fields ?? null))
      .not.toBe(presetFields);

    // Clic sulla tessera: il campo scelto va dove si è cliccato.
    await page.locator('#btn-select-card-field-memberName').click();
    await expect(page.locator('#btn-card-place-field')).toHaveAttribute('aria-pressed', 'true');
    const box = (await page.locator('#digital-card-live-preview').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.7);
    await expect(page.locator('#slider-card-field-x')).toHaveValue('30');
    await expect(page.locator('#slider-card-field-y')).toHaveValue('70');
    await expect
      .poll(async () =>
        (await driveProfile(page)).digitalCardConfig.fields.find((f: any) => f.id === 'memberName')?.xPercent,
      )
      .toBe(30);

    // Stemma automatico con «Annulla».
    await page.locator('#tab-card-bg-logo').click();
    const logoBefore = (await driveProfile(page)).logoImageDataUrl;
    await page.locator('#btn-card-generate-emblem').click();
    await expect(toast(page, /^Stemma creato per/)).toBeVisible();
    await expect.poll(async () => (await driveProfile(page)).logoImageDataUrl).toMatch(/^data:image\//);
    await toast(page, /^Stemma creato per/).getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveProfile(page)).logoImageDataUrl).toBe(logoBefore);

    // Nomi delle assicurazioni: si salvano scrivendo; il ripristino ha «Annulla».
    await page.locator('#tab-card-insurance-names').click();
    await page.locator('#input-insurance-label-Gold').fill('Oro Annuale');
    await expect.poll(async () => (await driveProfile(page)).insuranceTypeLabels?.Gold).toBe('Oro Annuale');
    await page.locator('#btn-card-reset-insurance-names').click();
    await expect.poll(async () => (await driveProfile(page)).insuranceTypeLabels?.Gold).toBe('Gold Annuale');
    await expect(page.locator('#input-insurance-label-Gold')).toHaveValue('Gold Annuale');
    await toast(page, 'Nomi delle assicurazioni riportati').getByRole('button', { name: 'Annulla' }).click();
    await expect.poll(async () => (await driveProfile(page)).insuranceTypeLabels?.Gold).toBe('Oro Annuale');

    await expectNoAxeViolations(page, 'dialog[open]');

    // Passando alla tessera del socio, finché non lo si sceglie si vede un esempio e non si scarica.
    await page.locator('#btn-digital-card-mode-card').click();
    await expect(panel(page)).toContainText('Scegli un socio: intanto vedi una tessera d’esempio.');
    await expect(page.locator('#btn-download-digital-card-pdf')).toBeDisabled();
    await page.locator('#input-digital-card-member').fill('Socio 1');
    await panel(page).getByRole('listbox').getByRole('option').first().click();
    await expect(page.locator('#btn-download-digital-card-pdf')).toBeEnabled();
    await expect(page.locator('#input-digital-card-number')).toBeVisible();
  });
});

test.describe('Tessera digitale (telefono)', () => {
  test('nessuno scorrimento orizzontale nei due modi; azioni in fondo su una riga', async ({ page }) => {
    await startOnMembersPage(page);
    await page.setViewportSize(PHONE);
    await openFirstMemberCard(page);
    await expectNoHorizontalScroll(page);
    const pdf = await page.locator('#btn-download-digital-card-pdf').boundingBox();
    const png = await page.locator('#btn-download-digital-card-png').boundingBox();
    expect(Math.abs(pdf!.y - png!.y)).toBeLessThan(2);
    await expectNoAxeViolations(page, 'dialog[open]');

    await page.locator('#btn-digital-card-mode-design').click();
    await expect(page.locator('#tab-card-positions')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.locator('#tab-card-insurance-names').click();
    await expectNoHorizontalScroll(page);
  });
});

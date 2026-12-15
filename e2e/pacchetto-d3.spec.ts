// Pacchetto D-3: pagina Assemblee e cariche (2b-10) e pagina Bandi (2b-11), sul finto Google Drive.
// SE UN TEST FALLISCE: una di queste funzioni non fa più quello che l'utente ha chiesto. Correggi la modifica, non il test.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login, openApp, setDriveDb, waitDriveLoaded } from './helpers';

const PHONE = { width: 390, height: 844 };
const nav = (p: Page) => p.getByRole('navigation', { name: 'Navigazione principale' });
const toast = (p: Page, text: string | RegExp) => p.getByRole('status').filter({ hasText: text });
const panel = (p: Page, name: string) => p.getByRole('dialog', { name, exact: true });
const drive = (p: Page) => p.evaluate(() => JSON.parse((window as any).__drive.content));
const uploads = (p: Page) => p.evaluate(() => (window as any).__drive.uploads || []);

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

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function start(page: Page, section: string) {
  await openApp(page);
  await setDriveDb(
    page,
    new Function(
      'db',
      `db.roles = [{ id: 'r-pres', roleTitle: 'Presidente', category: 'consiglio_direttivo', personName: 'Anna Bianchi',
          phone: '333 1234567', email: '', appointmentDate: '${iso(shift(-700))}', expiryDate: '${iso(shift(30))}', notes: '' }];
       db.assemblies = [{ id: 'a-old', fiscalYear: ${YEAR - 1}, title: 'Assemblea di bilancio', type: 'ordinaria_rendiconto',
          scheduledDate: '${iso(shift(20))}', approvalDeadline: '${iso(shift(40))}', status: 'da_convocare', minutesSummary: 'Rendiconto' }];
       db.grants = [{ id: 'g-old', title: 'Sport di tutti', promoter: 'Sport e Salute', submissionDeadline: '${iso(shift(9))}',
          reportingDeadline: '${iso(shift(200))}', status: 'in_preparazione', requestedAmount: 5000, approvedAmount: 0,
          keyCharacteristics: 'Spese per istruttori', usefulContacts: 'Ufficio bandi', portalUrl: 'https://bandi.example.org',
          documents: [{ id: 'd-old', name: 'Avviso.pdf', category: 'bando_avviso', uploadedAt: '${iso(shift(-3))}', notes: '' }],
          notes: '' }];`,
    ) as (db: any) => void,
  );
  await login(page);
  await waitDriveLoaded(page);
  // Il pulsante può avere il numero delle cose urgenti accanto (es. «Bandi 1»).
  await nav(page)
    .getByRole('button', { name: new RegExp(`^${section}( \\d+)?$`) })
    .click();
}

async function chooseFile(page: Page, click: () => Promise<void>, name: string) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click()]);
  await chooser.setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prova') });
}

test.describe('Assemblee e cariche (computer)', () => {
  test('cariche: nuova, rinnova, elimina con Annulla; assemblee: stato e nuova', async ({ page }) => {
    await start(page, 'Assemblee e cariche');
    await expect(page.getByTestId('governance-summary')).toHaveText(
      '1 carica · 1 da sistemare · 1 assemblea da convocare',
    );
    const pres = page.getByTestId('role-row-r-pres');
    await expect(pres).toContainText('Scade tra 30 giorni');
    await expect(pres).toContainText(`scade il ${display(shift(30))}`);

    // Nuova carica: gli errori compaiono sul modulo.
    await page.locator('#btn-governance-new-role').click();
    const form = panel(page, 'Nuova carica');
    await form.locator('#btn-role-save').click();
    await expect(form).toContainText('Scrivi la carica');
    await expect(form).toContainText('Scrivi chi la ricopre');
    await form.locator('#input-role-title').fill('Responsabile tutela minori');
    await form.locator('#select-role-category').selectOption('tutela_minori_safeguarding');
    await form.locator('#input-role-person').fill('Marco Rossi');
    await form.locator('#input-role-appointment').fill(iso(shift(0)));
    await form.locator('#input-role-expiry').fill(iso(shift(1000)));
    await form.locator('#btn-role-save').click();
    await expect(toast(page, 'Carica «Responsabile tutela minori» aggiunta')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).roles.map((r: any) => `${r.roleTitle}|${r.personName}`), {
        timeout: 15_000,
      })
      .toContain('Responsabile tutela minori|Marco Rossi');

    // Rinnovo del Presidente dal menu della riga.
    await page.getByRole('button', { name: 'Altre azioni per Presidente' }).click();
    await page.getByRole('menuitem', { name: 'Modifica o rinnova' }).click();
    const edit = panel(page, 'Modifica Presidente');
    await edit.locator('#input-role-expiry').fill(iso(shift(1000)));
    await edit.locator('#btn-role-save').click();
    await expect(toast(page, 'Carica «Presidente» salvata')).toBeVisible();
    await expect(pres).toContainText('In carica');
    await expect
      .poll(async () => (await drive(page)).roles.find((r: any) => r.id === 'r-pres')?.expiryDate, { timeout: 15_000 })
      .toBe(iso(shift(1000)));

    // Elimina subito, poi «Annulla»: torna al suo posto.
    await page.getByRole('button', { name: 'Altre azioni per Presidente' }).click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    await expect(pres).toHaveCount(0);
    await expect
      .poll(async () => (await drive(page)).roles.some((r: any) => r.id === 'r-pres'), { timeout: 15_000 })
      .toBe(false);
    await toast(page, 'Carica «Presidente» eliminata').getByRole('button', { name: 'Annulla' }).click();
    await expect(pres).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).roles.map((r: any) => r.id)[0], { timeout: 15_000 })
      .toBe('r-pres');

    // Stato dell'assemblea direttamente sulla riga.
    await page.getByTestId('assembly-row-a-old').getByLabel('Stato').selectOption('convocata');
    await expect
      .poll(async () => (await drive(page)).assemblies.find((a: any) => a.id === 'a-old')?.status, { timeout: 15_000 })
      .toBe('convocata');

    // Pianifica assemblea: titolo e date proposti, si salva subito.
    await page.locator('#btn-governance-new-assembly').click();
    const asm = panel(page, 'Pianifica assemblea');
    await expect(asm.locator('#input-asm-title')).not.toHaveValue('');
    await asm.locator('#select-asm-type').selectOption('consiglio_direttivo');
    await asm.locator('#input-asm-title').fill('Consiglio di settembre');
    await asm.locator('#btn-asm-save').click();
    await expect(toast(page, 'Assemblea pianificata')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).assemblies.map((a: any) => `${a.title}|${a.status}`), { timeout: 15_000 })
      .toContain('Consiglio di settembre|da_convocare');
  });

  test('verbale su Drive, documento caricato ed eliminato da Drive con conferma', async ({ page }) => {
    await start(page, 'Assemblee e cariche');
    const docs = page.getByTestId('governance-docs');
    await expect(docs).toContainText('Nessun documento nella cartella');

    // «Salva il verbale su Drive»: file nella cartella dei verbali, assemblea svolta e collegata.
    await page.locator('#btn-asm-minutes-a-old').click();
    await expect(toast(page, /Verbale «.+» salvato su Drive/)).toBeVisible();
    await expect(page.getByTestId('drive-doc-file1')).toBeVisible();
    expect((await uploads(page))[0]).toMatchObject({ id: 'file1', parent: 'folder-verbali_governance' });
    await expect
      .poll(
        async () => {
          const a = (await drive(page)).assemblies.find((x: any) => x.id === 'a-old');
          return `${a.status}|${a.driveFileId}`;
        },
        { timeout: 15_000 },
      )
      .toBe('svolta_approvata|file1');
    await expect(page.getByTestId('assembly-row-a-old')).toContainText('Verbale su Drive');

    // Un documento qualsiasi dal menu «Altro».
    await chooseFile(
      page,
      async () => {
        await page.getByTestId('governance-header').getByRole('button', { name: 'Altro' }).click();
        await page.getByRole('menuitem', { name: 'Carica un documento su Drive' }).click();
      },
      'statuto.pdf',
    );
    await expect(toast(page, 'File «statuto.pdf» caricato su Drive')).toBeVisible();
    await expect(page.getByTestId('drive-doc-file2')).toContainText('statuto.pdf');

    // Eliminare da Drive non si può annullare: chiede conferma.
    await page.getByRole('button', { name: 'Elimina statuto.pdf da Drive' }).click();
    const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: /Eliminare «statuto\.pdf»/ }));
    await expect(confirm).toContainText('non si può recuperare');
    await confirm.getByRole('button', { name: 'Elimina da Drive' }).click();
    await expect(toast(page, 'File «statuto.pdf» eliminato da Drive')).toBeVisible();
    await expect(page.getByTestId('drive-doc-file2')).toHaveCount(0);
    await expect(page.getByTestId('drive-doc-file1')).toBeVisible();
  });
});

test.describe('Assemblee e cariche (telefono)', () => {
  test('righe senza scorrimento orizzontale e senza problemi di accessibilità', async ({ page }) => {
    await start(page, 'Assemblee e cariche');
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('role-row-r-pres')).toBeVisible();
    await expect(page.getByTestId('assembly-row-a-old')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
  });
});

test.describe('Bandi (computer)', () => {
  test('nuovo, filtro, scheda, modifica, documenti registrati e caricati, Togli e elimina con Annulla', async ({
    page,
  }) => {
    await start(page, 'Bandi');
    await expect(page.getByTestId('grants-summary')).toHaveText(
      /^1 bando · 1 attivo · Richiesti 5\.?000,00\s€ · Approvati 0,00\s€ · 1 documento$/,
    );
    const old = page.getByTestId('grant-row-g-old');
    await expect(old).toContainText(`Domanda entro il ${display(shift(9))} · tra 9 giorni`);

    // Filtro per stato.
    await page.locator('#select-grants-status').selectOption('presentato');
    await expect(page.getByTestId('grants-list')).toContainText('Nessun bando con questo stato');
    await page.locator('#select-grants-status').selectOption('ALL');
    await expect(old).toBeVisible();

    // Nuovo bando.
    await page.locator('#btn-grants-new').click();
    const form = panel(page, 'Nuovo bando');
    await form.locator('#btn-grant-save').click();
    await expect(form).toContainText('Scrivi il titolo');
    await form.locator('#input-grant-title').fill('Contributo comunale');
    await form.locator('#input-grant-promoter').fill('Comune di Massa');
    await form.locator('#input-grant-requested').fill('1200');
    await form.locator('#btn-grant-save').click();
    await expect(toast(page, 'Bando «Contributo comunale» aggiunto')).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).grants.map((g: any) => `${g.title}|${g.requestedAmount}`), {
        timeout: 15_000,
      })
      .toEqual(['Contributo comunale|1200', 'Sport di tutti|5000']);

    // Scheda del bando e modifica.
    await page.getByRole('button', { name: 'Apri la scheda di Sport di tutti' }).click();
    const detail = panel(page, 'Sport di tutti');
    await expect(detail).toContainText('Spese per istruttori');
    await expect(detail.getByRole('link', { name: 'Apri il portale del bando' })).toHaveAttribute(
      'href',
      'https://bandi.example.org',
    );
    await detail.locator('#btn-grant-edit').click();
    const edit = panel(page, 'Modifica Sport di tutti');
    await edit.locator('#select-grant-status').selectOption('presentato');
    await edit.locator('#btn-grant-save').click();
    await expect(toast(page, 'Bando «Sport di tutti» salvato')).toBeVisible();
    await expect(detail).toContainText('Domanda presentata');

    // Documento registrato solo nella scheda.
    await detail.locator('#btn-grant-doc-add').click();
    await expect(detail).toContainText('Scrivi il nome del documento');
    await detail.locator('#input-grant-doc-name').fill('Statuto firmato');
    await detail.locator('#select-grant-doc-category').selectOption('allegato_tecnico');
    await detail.locator('#btn-grant-doc-add').click();
    await expect(toast(page, 'Documento «Statuto firmato» registrato')).toBeVisible();

    // File caricato su Drive nella cartella dei bandi.
    await chooseFile(page, () => detail.locator('#btn-grant-doc-upload').click(), 'preventivo.pdf');
    await expect(toast(page, 'Documento «preventivo.pdf» salvato su Drive')).toBeVisible();
    await expect(detail.getByRole('link', { name: 'Apri preventivo.pdf su Drive' })).toBeVisible();
    expect((await uploads(page))[0]).toMatchObject({
      name: 'Sport_di_tutti_preventivo.pdf',
      parent: 'folder-bandi_progetti',
    });
    await expect
      .poll(
        async () =>
          (await drive(page)).grants
            .find((g: any) => g.id === 'g-old')
            .documents.map((d: any) => `${d.name}|${d.category}|${d.driveFileId || ''}|${d.notes}`),
        { timeout: 15_000 },
      )
      .toEqual([
        'Avviso.pdf|bando_avviso||',
        'Statuto firmato|allegato_tecnico||',
        'preventivo.pdf|allegato_tecnico|file1|Archiviato su Google Drive',
      ]);

    // «Togli» con Annulla dentro la scheda: il documento torna al suo posto.
    await detail.getByRole('button', { name: 'Togli Avviso.pdf dalla scheda' }).click();
    await expect(detail.getByTestId('grant-doc-d-old')).toHaveCount(0);
    await expect(detail.getByTestId('grant-notice')).toContainText('Documento «Avviso.pdf» tolto');
    await detail.locator('#btn-grant-doc-undo').click();
    await expect(detail.getByTestId('grant-doc-d-old')).toBeVisible();
    await expect(detail.getByTestId('grant-notice')).toHaveCount(0);
    await expect
      .poll(async () => (await drive(page)).grants.find((g: any) => g.id === 'g-old').documents[0]?.id, {
        timeout: 15_000,
      })
      .toBe('d-old');

    // Scheda riepilogativa su Drive.
    await detail.locator('#btn-grant-summary').click();
    await expect(detail.getByTestId('grant-notice')).toContainText('Scheda del bando salvata su Drive');
    await expect(detail.getByRole('link', { name: 'Apri la scheda su Drive' })).toHaveAttribute(
      'href',
      'https://drive.example/file2',
    );
    expect((await uploads(page))[1]).toMatchObject({
      name: 'Scheda_Bando_Sport_di_tutti.txt',
      parent: 'folder-bandi_progetti',
    });

    // Elimina il bando subito, poi «Annulla»: torna al suo posto con i documenti.
    await detail.locator('#btn-grant-delete').click();
    await expect(detail).toHaveCount(0);
    await expect(old).toHaveCount(0);
    await expect
      .poll(async () => (await drive(page)).grants.map((g: any) => g.id).includes('g-old'), { timeout: 15_000 })
      .toBe(false);
    await toast(page, 'Bando «Sport di tutti» eliminato').getByRole('button', { name: 'Annulla' }).click();
    await expect(old).toBeVisible();
    await expect
      .poll(async () => (await drive(page)).grants.map((g: any) => `${g.title}|${(g.documents || []).length}`), {
        timeout: 15_000,
      })
      .toEqual(['Contributo comunale|0', 'Sport di tutti|3']);
  });
});

test.describe('Bandi (telefono)', () => {
  test('elenco e scheda senza scorrimento orizzontale e senza problemi di accessibilità', async ({ page }) => {
    await start(page, 'Bandi');
    await page.setViewportSize(PHONE);
    await expect(page.getByTestId('grant-row-g-old')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'main');
    await page.getByRole('button', { name: 'Apri la scheda di Sport di tutti' }).click();
    await expect(panel(page, 'Sport di tutti')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page, 'dialog[open]');
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import type { Member } from '../types';
import { MembersHeader, membersMenuItems, type MembersHeaderProps } from './MembersHeader';
import { MembersFormPanel } from './MembersFormPanel';
import { MembersStatus } from './MembersStatus';
import { MembersFilterBar } from './MembersFilterBar';
import { MembersSection, type MembersSectionProps } from './MembersSection';
import { memberMenuItems, type MemberRowHandlers } from './memberRow';
import { DEFAULT_MEMBER_SORT, NO_MEMBER_FILTERS } from './registry';
import { MemberPanelBody, memberPanelActions, type MemberPanelHandlers } from './MemberPanel';
import { MemberForm } from './MemberForm';
import { RenewCardForm } from './RenewCardForm';
import { MembersRenewals } from './MembersRenewals';
import { renewalFormFor } from './renewal';
import { memberFormFrom, newMemberForm, withIssueDate } from './memberForm';

// Redesign tappa 2b-5a — pagina Soci: testata, menu "Altro", pannello Modulo Google, filtri, elenco (scelte 1–13).

const text = (fragment: string): string =>
  fragment
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const noop = () => {};
const profile = { ...INITIAL_ASSOCIATION_PROFILE, activeYear: 2027 };

const member = (id: string, childName: string, extra: Partial<Member> = {}): Member => ({
  id,
  childName,
  birthDate: '14/06/2016',
  birthPlace: 'Massa',
  group: '6-11',
  childFiscalCode: 'RSSNNA16A41F023X',
  childAddress: '',
  parentName: 'Paola Rossi',
  parentFiscalCode: 'RSSPLA80A41F023X',
  parentPhone: '333 1234567',
  parentEmail: 'paola@example.com',
  membershipCardNumber: 'T-1',
  isPaid: true,
  expiryDate: '31/12/2027',
  insuranceType: 'Gold',
  photoConsent: true,
  allergies: '',
  notesConditions: '',
  formSignedAndArchived: false,
  ...extra,
});

const anna = member('m1', 'Anna Rossi', {
  isPaid: false,
  allergies: 'Arachidi',
  photoConsent: false,
  signedFormEmailSent: true,
  formSignedAndArchived: true,
  cardValidityType: 'tessera_365',
});
const empty = member('m2', 'Bruno Vuoto', {
  birthDate: '',
  birthPlace: '',
  childFiscalCode: '',
  parentName: '',
  parentFiscalCode: '',
  parentPhone: '',
  parentEmail: '',
  membershipCardNumber: '',
  expiryDate: '',
});

const handlers: MemberRowHandlers = {
  onOpen: noop,
  onEdit: noop,
  onRenew: noop,
  onReceipt: noop,
  onConsent: noop,
  onDigitalCard: noop,
  onTogglePaid: noop,
  onToggleConfirmationEmail: noop,
  onToggleFormEmail: noop,
  onToggleFormSigned: noop,
  onCopyFiscalCode: noop,
};

const headerProps = (over: Partial<MembersHeaderProps> = {}): MembersHeaderProps => ({
  view: 'registry',
  renewalCount: 3,
  membersCount: 10,
  hasSheet: false,
  onNewMember: noop,
  onToggleRenewals: noop,
  onOpenForm: noop,
  onImportFile: noop,
  onDownloadTemplate: noop,
  onExportCsv: noop,
  onOpenSheet: noop,
  onClearRegistry: noop,
  ...over,
});

const cardTypes = [
  { id: 'Gold', label: 'Gold' },
  { id: 'Platinum', label: 'Platinum' },
];
const groups = [
  { id: '3-6', label: '3-6 anni' },
  { id: '6-11', label: '6-11 anni' },
];

const sectionProps = (over: Partial<MembersSectionProps> = {}): MembersSectionProps => ({
  total: 2,
  rows: [anna, empty],
  isDesktop: true,
  filters: NO_MEMBER_FILTERS,
  sort: DEFAULT_MEMBER_SORT,
  cardTypes,
  groups,
  limit: 50,
  onShowMore: noop,
  onFiltersChange: noop,
  onSortChange: noop,
  handlers,
  profile,
  onNewMember: noop,
  onImport: noop,
  summary: { tessera365: 1, types: [{ id: 'Gold', label: 'Gold', count: 2 }] },
  ...over,
});

describe('testata', () => {
  it('azione primaria, rinnovi e niente cassetto', () => {
    const html = renderToStaticMarkup(<MembersHeader {...headerProps()} />);
    assert.match(html, /id="btn-members-new-member"[^>]*>[\s\S]*Nuovo socio/);
    assert.match(html, /id="btn-members-open-renewals"/);
    assert.match(text(html), /Rinnovi e Tessera 365 \(3\)/);
    assert.doesNotMatch(html, /members-import-drawer-panel|btn-members-toggle-import-drawer/);
    assert.match(text(html), /Altro/);
  });

  it("nella vista Rinnovi il pulsante riporta all'elenco", () => {
    const html = renderToStaticMarkup(<MembersHeader {...headerProps({ view: 'renewals' })} />);
    assert.match(text(html), /Torna all'elenco dei soci/);
  });

  it('voci del menu "Altro" nell\'ordine della scelta 2', () => {
    const items = membersMenuItems(headerProps({ hasSheet: true, onOpenDigitalCardDesigner: noop }));
    assert.deepEqual(
      items.map((i) => i.label),
      [
        'Modulo Google soci…',
        'Importa soci da Excel o CSV',
        'Scarica il modello Excel vuoto',
        'Esporta i soci mostrati in CSV',
        'Apri il foglio Google dei soci',
        'Modello della tessera digitale',
        "Svuota l'anagrafica",
      ],
    );
    assert.equal(items.find((i) => i.id === 'card-designer')?.domId, 'btn-open-digital-card-designer');
    assert.equal(items.at(-1)?.tone, 'danger');
  });

  it('senza foglio, senza tessera digitale e senza soci le voci relative mancano', () => {
    const labels = membersMenuItems(headerProps({ membersCount: 0 })).map((i) => i.label);
    assert.ok(!labels.includes('Apri il foglio Google dei soci'));
    assert.ok(!labels.includes('Modello della tessera digitale'));
    assert.ok(!labels.includes("Svuota l'anagrafica"));
  });
});

describe('pannello Modulo Google', () => {
  it("campo dell'id, apri, sincronizza e personalizza", () => {
    const html = renderToStaticMarkup(
      <MembersFormPanel
        open
        formUrl="https://forms.example/x"
        formId="abc"
        busy={false}
        onFormIdChange={noop}
        onSync={noop}
        onCustomize={noop}
        onClose={noop}
      />,
    );
    assert.match(html, /id="input-members-google-form-id"[^>]*value="abc"/);
    assert.match(html, /href="https:\/\/forms.example\/x"/);
    assert.match(text(html), /Sincronizza le risposte/);
    assert.match(text(html), /Personalizza e crea il modulo/);
  });

  it('mentre sincronizza il pulsante è disattivato', () => {
    const html = renderToStaticMarkup(
      <MembersFormPanel open formId="" busy onFormIdChange={noop} onSync={noop} onCustomize={noop} onClose={noop} />,
    );
    assert.match(html, /<button[^>]*disabled=""[^>]*>[\s\S]*?Sincronizzazione…/);
    assert.doesNotMatch(html, /Apri il modulo/);
  });
});

describe('messaggio', () => {
  it('errore con role="alert", esito con role="status"', () => {
    const err = renderToStaticMarkup(<MembersStatus status={{ type: 'err', text: 'File vuoto' }} onDismiss={noop} />);
    assert.match(err, /role="alert"[\s\S]*File vuoto/);
    assert.match(err, /Chiudi il messaggio/);
    const ok = renderToStaticMarkup(
      <MembersStatus status={{ type: 'ok', text: 'Importati 3 soci' }} onDismiss={noop} />,
    );
    assert.match(ok, /role="status"/);
    assert.equal(renderToStaticMarkup(<MembersStatus status={null} onDismiss={noop} />), '');
  });
});

describe('filtri', () => {
  it('su computer: ricerca, tipo, gruppo, stato e ordinamento', () => {
    const html = renderToStaticMarkup(
      <MembersFilterBar
        filters={NO_MEMBER_FILTERS}
        sort={DEFAULT_MEMBER_SORT}
        isDesktop
        cardTypes={cardTypes}
        groups={groups}
        onChange={noop}
        onSortChange={noop}
      />,
    );
    assert.match(html, /id="input-members-search"/);
    assert.match(html, /id="select-members-status-filter"/);
    assert.match(text(html), /Tipo di tessera[\s\S]*Gruppo[\s\S]*Stato[\s\S]*Ordina per/);
    assert.match(text(html), /Quota da pagare/);
    assert.doesNotMatch(text(html), /Togli i filtri/);
  });

  it('su telefono i filtri stanno dietro "Filtri (n)"', () => {
    const html = renderToStaticMarkup(
      <MembersFilterBar
        filters={{ ...NO_MEMBER_FILTERS, status: 'UNPAID', group: '3-6' }}
        sort={DEFAULT_MEMBER_SORT}
        isDesktop={false}
        cardTypes={cardTypes}
        groups={groups}
        onChange={noop}
        onSortChange={noop}
      />,
    );
    assert.match(text(html), /Filtri \(2\)/);
    assert.doesNotMatch(html, /select-members-status-filter/);
    assert.match(text(html), /Togli i filtri/);
  });
});

describe('elenco su computer', () => {
  const html = renderToStaticMarkup(<MembersSection {...sectionProps()} />);

  it('id conservati della riga', () => {
    for (const id of [
      'btn-member-quick-info-name-m1',
      'btn-member-quick-info-m1',
      'btn-toggle-form-email-m1',
      'btn-toggle-form-signed-m1',
    ]) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
  });

  it('stati e note con testo', () => {
    const row = text(html);
    assert.match(row, /Da pagare/);
    assert.match(row, /Pagata/);
    assert.match(row, /Mail firma inviata/);
    assert.match(row, /Modulo firmato/);
    assert.match(row, /Modulo da firmare/);
    assert.match(row, /Allergie: Arachidi/);
    assert.match(row, /Senza consenso foto/);
    assert.match(row, /365/);
    assert.match(html, /aria-sort="ascending"/);
  });

  it('un socio senza dati non rompe la riga', () => {
    const row = text(html);
    assert.match(row, /Senza numero/);
    assert.match(row, /Nessuna email/);
    assert.match(html, /aria-label="Copia codice fiscale di Anna Rossi"/);
    assert.doesNotMatch(html, /Copia codice fiscale di Bruno Vuoto/);
  });

  it("riepilogo con i tipi dell'associazione", () => {
    assert.match(text(html), /Tessera 365: 1/);
    assert.match(text(html), /Gold: 2/);
  });
});

describe('elenco su telefono', () => {
  it('lista senza tabella', () => {
    const html = renderToStaticMarkup(<MembersSection {...sectionProps({ isDesktop: false })} />);
    assert.doesNotMatch(html, /<table/);
    assert.match(html, /id="btn-member-quick-info-name-m1"/);
    assert.match(text(html), /Da pagare/);
  });

  it('il menu della riga ha i quattro "Segna …" e gli id conservati', () => {
    const items = memberMenuItems(anna, handlers, { withToggles: true });
    const labels = items.map((i) => i.label);
    assert.ok(labels.includes('Segna quota pagata'));
    assert.ok(labels.includes('Segna email di conferma da inviare')); // senza valore conta come inviata, come prima
    assert.ok(labels.includes('Segna mail per la firma da inviare'));
    assert.ok(labels.includes('Segna modulo da firmare'));
    assert.equal(items.find((i) => i.id === 'consent')?.domId, 'btn-member-consent-pdf-m1');
    assert.equal(items.find((i) => i.id === 'digital-card')?.domId, 'btn-member-digital-card-m1');
    const desktop = memberMenuItems(anna, handlers, { withToggles: false }).map((i) => i.label);
    assert.deepEqual(desktop, ['Rinnova tessera', 'Emetti ricevuta', 'Modulo da firmare', 'Tessera digitale']);
  });
});

describe('elenco lungo e vuoti', () => {
  const many = Array.from({ length: 120 }, (_, i) => member('x' + i, 'Socio ' + i));

  it('mostra 50 soci alla volta', () => {
    const html = renderToStaticMarkup(<MembersSection {...sectionProps({ total: 120, rows: many })} />);
    assert.match(text(html), /Ne vedi 50 su 120/);
    assert.match(text(html), /Mostra altri 50/);
    assert.equal((html.match(/id="btn-member-quick-info-name-/g) || []).length, 50);
  });

  it('anagrafica vuota', () => {
    const html = renderToStaticMarkup(<MembersSection {...sectionProps({ total: 0, rows: [] })} />);
    assert.match(text(html), /Nessun socio in anagrafica/);
    assert.match(text(html), /Aggiungi socio/);
    assert.match(text(html), /Importa da Excel/);
  });

  it('nessun risultato con i filtri', () => {
    const html = renderToStaticMarkup(
      <MembersSection {...sectionProps({ total: 5, rows: [], filters: { ...NO_MEMBER_FILTERS, search: 'zz' } })} />,
    );
    assert.match(text(html), /Nessun socio corrisponde ai filtri/);
    assert.match(text(html), /Togli i filtri/);
  });
});

// Redesign tappa 2b-5b — scheda del socio nel pannello laterale (scelte 1–6).
const panelHandlers: MemberPanelHandlers = { ...handlers, onCopyText: noop, onDelete: noop };

describe('scheda del socio', () => {
  it('socio completo: quattro parti, Chiama e Scrivi, copie, ultimo invio, buono e consenso foto', () => {
    const m = { ...anna, voucherBalance: 15, signedFormSentAt: '02/05/2027', childAddress: 'Via Roma 1, Massa' };
    const html = renderToStaticMarkup(<MemberPanelBody member={m} profile={profile} handlers={panelHandlers} />);
    const body = text(html);
    assert.match(html, /id="member-quick-info-modal"/);
    for (const title of ['Socio', 'Tessera e quota', 'Genitore e contatti', 'Modulo e consensi']) {
      assert.match(body, new RegExp(title));
    }
    assert.match(html, /href="tel:3331234567"[^>]*>[\s\S]*?Chiama/);
    assert.match(html, /href="mailto:paola@example.com"[^>]*>[\s\S]*?Scrivi/);
    assert.match(html, /aria-label="Copia codice fiscale di Anna Rossi"/);
    assert.match(html, /aria-label="Copia codice fiscale del genitore di Anna Rossi"/);
    assert.match(html, /aria-label="Copia email di Anna Rossi"/);
    assert.match(body, /Via Roma 1, Massa/);
    assert.match(body, /Tessera 365 \(12 mesi\)/);
    assert.match(body, /Ultimo invio: 02\/05\/2027/);
    assert.match(body, /Arachidi/);
    assert.match(body, /Non autorizzato/);
    assert.match(body, /15,00/);
    assert.match(html, /aria-label="Da pagare, Anna Rossi"/);
    assert.match(html, /aria-label="Modulo firmato, Anna Rossi"/);
    assert.doesNotMatch(html, /id="btn-toggle-form-/); // gli id restano solo nella tabella
  });

  it('socio senza dati: niente Chiama, Scrivi né Copia; "Senza numero" e "Nessuna email"', () => {
    const html = renderToStaticMarkup(<MemberPanelBody member={empty} profile={profile} handlers={panelHandlers} />);
    const body = text(html);
    assert.doesNotMatch(html, /href="tel:/);
    assert.doesNotMatch(html, /href="mailto:/);
    assert.doesNotMatch(html, /aria-label="Copia /);
    assert.match(body, /Senza numero/);
    assert.match(body, /Nessuna email/);
    assert.match(body, /Codice fiscale mancante/);
    assert.match(body, /Nessuna allergia segnalata/);
  });

  it('azioni in ordine, con la tessera digitale solo se disponibile ed "Elimina socio" in fondo', () => {
    assert.deepEqual(
      memberPanelActions(anna, panelHandlers).map((a) => a.label),
      ['Modifica', 'Rinnova tessera', 'Emetti ricevuta', 'Modulo da firmare', 'Tessera digitale', 'Elimina socio'],
    );
    const { onDigitalCard: _omit, ...withoutCard } = panelHandlers;
    assert.deepEqual(
      memberPanelActions(anna, withoutCard).map((a) => a.id),
      ['edit', 'renew', 'receipt', 'consent', 'delete'],
    );
    const actions = memberPanelActions(anna, panelHandlers);
    assert.equal(actions[0].variant, 'primary');
    assert.equal(actions[actions.length - 1].variant, 'danger');
  });
});

describe('modulo socio (nuovo e modifica)', () => {
  const ageGroups = [
    { id: '6-11', label: '6-11 anni' },
    { id: 'Adulti', label: 'Adulti (18+ anni)' },
  ];
  const cardTypes = [{ id: 'Gold', label: 'Gold' }];
  const form = (props: Partial<Parameters<typeof MemberForm>[0]> = {}) =>
    renderToStaticMarkup(
      <MemberForm
        initial={newMemberForm('2026-10-05')}
        isNew
        ageGroups={ageGroups}
        cardTypes={cardTypes}
        profile={profile}
        today="2026-10-05"
        onSubmit={noop}
        onCancel={noop}
        {...props}
      />,
    );

  it('nuovo socio: quattro gruppi, adulto, incasso in cassa e "Aggiungi socio"', () => {
    const html = form();
    const body = text(html);
    for (const s of [
      'Socio adulto (maggiorenne)',
      'Nome e cognome',
      'Genitore o tutore',
      'Tessera e quota',
      'Modulo, salute e buono',
      "Registra l'incasso della tessera in cassa",
      'Annulla',
      'Aggiungi socio',
    ]) {
      assert.ok(body.includes(s), s);
    }
    assert.doesNotMatch(body, /Tessere precedenti/);
    assert.match(html, /<option value="tessera_365">/);
  });

  it('modifica: dati del socio, storico delle tessere e "Salva le modifiche", senza incasso', () => {
    const anna = member('m0', 'Anna Rossi', {
      cardHistory: [
        {
          id: 'h1',
          cardNumber: '25X9',
          issueDate: '2025-01-10',
          expiryDate: '31/12/2025',
          validityType: 'solare',
          insuranceType: 'Gold',
        },
      ],
    });
    const html = form({ initial: memberFormFrom(anna, '2026-10-05'), isNew: false, history: anna.cardHistory });
    const body = text(html);
    assert.match(html, /value="Anna Rossi"/);
    assert.match(body, /Tessere precedenti/);
    assert.match(body, /N° 25X9/);
    assert.match(body, /Salva le modifiche/);
    assert.doesNotMatch(body, /Registra l'incasso/);
  });

  it('con emissione a marzo la Tessera 365 non si può scegliere', () => {
    const html = form({ initial: withIssueDate(newMemberForm('2026-10-05'), '2026-03-10') });
    assert.match(html, /<option value="tessera_365" disabled="">/);
  });
});

describe('rinnovo della tessera', () => {
  const csen = { ...profile, affiliation: 'Affiliata CSEN' };
  const anna26 = member('m5', 'Anna Rossi', { membershipCardNumber: '26X1', expiryDate: '31/12/2026' });

  it('pannello: tessera attuale, nuova scadenza calcolata, incasso spuntato, "Rinnova tessera"', () => {
    const html = renderToStaticMarkup(
      <RenewCardForm
        member={anna26}
        initial={renewalFormFor(anna26, csen, '2026-10-05')}
        cardTypes={[{ id: 'Gold' }]}
        profile={csen}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    const body = text(html);
    assert.match(body, /Tessera attuale: 26X1 · scade il 31\/12\/2026/);
    assert.match(body, /Nuova scadenza: 05\/10\/2027/);
    assert.match(body, /Se lo lasci vuoto scrivo «In emissione CSEN»/);
    assert.match(html, /<input type="checkbox"[^>]*checked=""[^>]*>\s*<span>Registra l&#x27;incasso in cassa/);
    assert.match(body, /Annulla Rinnova tessera$/);
  });

  it('pannello: la scadenza attuale salvata come 2026-12-31 si legge come nelle altre schede', () => {
    const iso = { ...anna26, expiryDate: '2026-12-31' };
    const html = renderToStaticMarkup(
      <RenewCardForm
        member={iso}
        initial={renewalFormFor(iso, csen, '2026-10-05')}
        cardTypes={[{ id: 'Gold' }]}
        profile={csen}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(text(html), /Tessera attuale: 26X1 · scade il 31 dicembre 2026/);
  });

  it('senza tessera: "Nessuna tessera"; con emissione a marzo la Tessera 365 non si può scegliere', () => {
    const html = renderToStaticMarkup(
      <RenewCardForm
        member={empty}
        initial={renewalFormFor(empty, csen, '2026-03-10')}
        cardTypes={[{ id: 'Gold' }]}
        profile={csen}
        onSubmit={noop}
        onCancel={noop}
      />,
    );
    assert.match(text(html), /Nessuna tessera/);
    assert.match(html, /<option value="tessera_365" disabled="">/);
  });
});

describe('vista Rinnovi', () => {
  const ref = new Date(2026, 11, 1);
  const expired = member('r1', 'Carlo Scaduto', { expiryDate: '30/11/2026' });
  const active = member('r2', 'Dora Attiva', { expiryDate: '31/12/2027', cardValidityType: 'tessera_365' });
  const view = (members: Member[], isDesktop = true) =>
    renderToStaticMarkup(
      <MembersRenewals members={members} isDesktop={isDesktop} profile={profile} handlers={handlers} today={ref} />,
    );

  it('computer: numeri in alto, "Da rinnovare" scelto, solo chi va rinnovato con stato e "Rinnova tessera"', () => {
    const html = view([expired, active]);
    const body = text(html);
    assert.match(body, /Tessere 365 attive 1/);
    assert.match(body, /Da rinnovare o in scadenza 1/);
    assert.match(html, /aria-pressed="true"[^>]*>Da rinnovare \(1\)/);
    assert.match(html, /aria-pressed="false"[^>]*>Tutti i soci \(2\)/);
    assert.match(body, /Carlo Scaduto/);
    assert.match(body, /Scaduta/);
    assert.doesNotMatch(body, /Dora Attiva/);
    assert.match(html, /id="btn-member-renew-r1"/);
    assert.match(html, /<table/);
  });

  it('nessuno da rinnovare: stato vuoto; telefono: lista senza tabella', () => {
    assert.match(text(view([active])), /Nessun socio da rinnovare/);
    const phone = view([expired], false);
    assert.doesNotMatch(phone, /<table/);
    assert.match(phone, /id="btn-member-renew-r1"/);
    assert.match(text(phone), /Scaduta/);
    const isoPhone = text(view([{ ...expired, expiryDate: '2026-11-30' }], false));
    assert.match(isoPhone, /30 novembre 2026/);
    assert.doesNotMatch(isoPhone, /2026-11-30/);
  });
});

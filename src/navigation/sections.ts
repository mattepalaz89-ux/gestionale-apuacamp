/**
 * Elenco centrale delle sezioni (redesign, spec §6.2): UNICA fonte per barra laterale,
 * menu del telefono, barra in basso, ricerca delle funzioni e titolo della pagina.
 * Per aggiungere una funzione si aggiunge una voce qui (titolo in src/i18n/it.ts),
 * mai una voce di menu scritta a mano.
 */
import {
  Archive,
  Award,
  Building2,
  CalendarClock,
  CalendarDays,
  FileSpreadsheet,
  FileText,
  Gift,
  HardDrive,
  IdCard,
  Landmark,
  ListTodo,
  Receipt,
  ShoppingBag,
  TrendingUp,
  TriangleAlert,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '../i18n';

/** Le pagine di oggi (prima del redesign). */
export type NavTab =
  | 'dashboard'
  | 'cashflow'
  | 'members'
  | 'cards'
  | 'events'
  | 'gadgets'
  | 'grants'
  | 'staff'
  | 'governance'
  | 'receipts_config'
  | 'notifications'
  | 'backup';

/** Vista da mostrare: una pagina di oggi o la pagina Scadenze. */
export type ViewId = NavTab | 'deadlines' | 'vouchers';

/** Parte di una pagina "contenitore" di oggi (Archivio, Modelli ricevute). */
export type ViewPart = 'registry' | 'receipt-settings' | 'association' | 'drive' | 'year' | 'import-export' | 'reset';

export type CategoryId = 'oggi' | 'andamento' | 'persone' | 'attivita' | 'soldi' | 'associazione' | 'impostazioni';

export type SectionId =
  | 'oggi'
  | 'andamento'
  | 'soci'
  | 'tessere'
  | 'staff'
  | 'eventi'
  | 'gadget'
  | 'cassa'
  | 'ricevute'
  | 'buoni'
  | 'scadenze'
  | 'assemblee'
  | 'bandi'
  | 'dati-associazione'
  | 'ricevute-email'
  | 'drive-backup'
  | 'anno-archivio'
  | 'importa-esporta'
  | 'azzera';

/** Da dove viene il numero mostrato accanto alla voce. */
export type BadgeSource = 'notifications' | 'members' | 'activeCards' | 'gadgetOrders' | 'grants';

/** Comandi che l'app sa aprire direttamente quando si sceglie un'azione dalla ricerca. */
export type AppIntent =
  | 'new-transaction'
  | 'new-expense'
  | 'open-funds'
  | 'new-recurring'
  | 'export-accounting'
  | 'open-resolved-alerts'
  | 'open-urgent-alerts'
  | 'show-income'
  | 'show-expense'
  | 'open-year-picker'
  | 'new-event'
  | 'new-booking'
  | 'new-member'
  | 'open-members-form'
  | 'export-members'
  | 'cards-to-renew'
  | 'new-receipt'
  | 'open-paper-receipts'
  | 'new-gift-voucher'
  | 'open-voucher-designer'
  | 'new-deadline'
  | 'new-staff-payment'
  | 'new-staff-member'
  | 'staff-thresholds'
  | 'new-assembly'
  | 'new-role'
  | 'new-grant'
  | 'new-gadget-order'
  | 'open-setup-wizard'
  | 'close-year'
  | 'open-receipt-texts'
  | 'open-receipt-stamp'
  | 'open-receipt-email'
  | 'open-receipt-discounts';

export interface SectionAction {
  id: string;
  titleKey: MessageKey;
  keywords: readonly string[];
  intent?: AppIntent;
}

export interface Section {
  id: SectionId;
  category: CategoryId;
  titleKey: MessageKey;
  icon: LucideIcon;
  keywords: readonly string[];
  view: ViewId;
  part?: ViewPart;
  badge?: BadgeSource;
  actions: readonly SectionAction[];
}

export interface Category {
  id: CategoryId;
  /** Oggi e Andamento non hanno un'etichetta di categoria. */
  titleKey?: MessageKey;
}

export const CATEGORIES: readonly Category[] = [
  { id: 'oggi' },
  { id: 'andamento' },
  { id: 'persone', titleKey: 'nav.categories.persone' },
  { id: 'attivita', titleKey: 'nav.categories.attivita' },
  { id: 'soldi', titleKey: 'nav.categories.soldi' },
  { id: 'associazione', titleKey: 'nav.categories.associazione' },
  { id: 'impostazioni', titleKey: 'nav.categories.impostazioni' },
];

export const SECTIONS: readonly Section[] = [
  {
    id: 'oggi',
    category: 'oggi',
    titleKey: 'nav.sections.oggi',
    icon: ListTodo,
    keywords: ['notifiche', 'avvisi', 'da fare', 'promemoria'],
    view: 'notifications',
    badge: 'notifications',
    actions: [
      {
        id: 'avvisi-risolti',
        titleKey: 'nav.actions.oggi.avvisi-risolti',
        keywords: ['archivio', 'risolti', 'rimandati', 'riapri'],
        intent: 'open-resolved-alerts',
      },
      {
        id: 'avvisi-urgenti',
        titleKey: 'nav.actions.oggi.avvisi-urgenti',
        keywords: ['urgenti', 'urgente', 'da sistemare'],
        intent: 'open-urgent-alerts',
      },
    ],
  },
  {
    id: 'andamento',
    category: 'andamento',
    titleKey: 'nav.sections.andamento',
    icon: TrendingUp,
    keywords: ['cruscotto', 'dashboard', 'saldo', 'report', 'statistiche', 'bilancio'],
    view: 'dashboard',
    actions: [
      {
        id: 'esporta-contabilita',
        titleKey: 'nav.actions.andamento.esporta-contabilita',
        keywords: ['excel', 'bilancio', 'xlsx', 'rendiconto'],
        intent: 'export-accounting',
      },
    ],
  },
  {
    id: 'soci',
    category: 'persone',
    titleKey: 'nav.sections.soci',
    icon: Users,
    keywords: ['anagrafica', 'iscritti', 'minori', 'adulti', 'buoni spesa'],
    view: 'members',
    badge: 'members',
    actions: [
      {
        id: 'nuovo-socio',
        titleKey: 'nav.actions.soci.nuovo-socio',
        keywords: ['iscrivi', 'nuovo socio', 'anagrafica'],
        intent: 'new-member',
      },
      {
        id: 'modulo-google',
        titleKey: 'nav.actions.soci.modulo-google',
        keywords: ['modulo', 'form', 'iscrizione online', 'sincronizza', 'risposte'],
        intent: 'open-members-form',
      },
      {
        id: 'esporta-csv',
        titleKey: 'nav.actions.soci.esporta-csv',
        keywords: ['esporta', 'csv', 'elenco soci', 'scarica'],
        intent: 'export-members',
      },
    ],
  },
  {
    id: 'tessere',
    category: 'persone',
    titleKey: 'nav.sections.tessere',
    icon: IdCard,
    keywords: ['tesseramento', 'coperture', 'assicurazione'],
    view: 'cards',
    badge: 'activeCards',
    actions: [
      {
        id: 'rinnova',
        titleKey: 'nav.actions.tessere.rinnova',
        keywords: ['rinnovo', 'tessera 365', 'scadute'],
        intent: 'cards-to-renew',
      },
      { id: 'tessera-digitale', titleKey: 'nav.actions.tessere.tessera-digitale', keywords: ['wallet', 'tesserino'] },
    ],
  },
  {
    id: 'staff',
    category: 'persone',
    titleKey: 'nav.sections.staff',
    icon: UserCheck,
    keywords: ['collaboratori', 'istruttori', 'compensi', 'rimborsi'],
    view: 'staff',
    actions: [
      {
        id: 'compenso',
        titleKey: 'nav.actions.staff.compenso',
        keywords: ['compenso', 'rimborso', 'liquidazione', 'quietanza'],
        intent: 'new-staff-payment',
      },
      {
        id: 'nuovo-collaboratore',
        titleKey: 'nav.actions.staff.nuovo-collaboratore',
        keywords: ['istruttore', 'allenatore', 'volontario'],
        intent: 'new-staff-member',
      },
      {
        id: 'soglie',
        titleKey: 'nav.actions.staff.soglie',
        keywords: ['inps', 'irpef', '5000', '15000'],
        intent: 'staff-thresholds',
      },
    ],
  },
  {
    id: 'eventi',
    category: 'attivita',
    titleKey: 'nav.sections.eventi',
    icon: CalendarDays,
    keywords: ['attività', 'uscite', 'campi', 'iscrizioni', 'briefing'],
    view: 'events',
    actions: [
      {
        id: 'nuovo-evento',
        titleKey: 'nav.actions.eventi.nuovo-evento',
        keywords: ['nuovo evento', 'uscita', 'campo', 'gita', 'attività'],
        intent: 'new-event',
      },
      {
        id: 'nuova-iscrizione',
        titleKey: 'nav.actions.eventi.nuova-iscrizione',
        keywords: ['nuova iscrizione', 'iscrivi', 'prenotazione'],
        intent: 'new-booking',
      },
      {
        id: 'iscrizioni',
        titleKey: 'nav.actions.eventi.iscrizioni',
        keywords: ['iscritto', 'prenotazione', 'allergie', 'intolleranze'],
      },
    ],
  },
  {
    id: 'gadget',
    category: 'attivita',
    titleKey: 'nav.sections.gadget',
    icon: ShoppingBag,
    keywords: ['magliette', 'ordini', 'giacenze', 'consegne'],
    view: 'gadgets',
    badge: 'gadgetOrders',
    actions: [
      {
        id: 'nuovo-ordine',
        titleKey: 'nav.actions.gadget.nuovo-ordine',
        keywords: ['maglietta', 'felpa', 'prenotazione'],
        intent: 'new-gadget-order',
      },
    ],
  },
  {
    id: 'cassa',
    category: 'soldi',
    titleKey: 'nav.sections.cassa',
    icon: Wallet,
    keywords: ['movimenti', 'entrate', 'uscite', 'prima nota', 'saldo', 'conti'],
    view: 'cashflow',
    actions: [
      {
        id: 'registra-incasso',
        titleKey: 'nav.actions.cassa.registra-incasso',
        keywords: ['incasso', 'entrata', 'pagamento ricevuto'],
        intent: 'new-transaction',
      },
      {
        id: 'registra-spesa',
        titleKey: 'nav.actions.cassa.registra-spesa',
        keywords: ['spesa', 'uscita', 'pagamento'],
        intent: 'new-expense',
      },
      { id: 'duplicati', titleKey: 'nav.actions.cassa.duplicati', keywords: ['doppioni', 'duplicati'] },
      {
        id: 'fondo-conti',
        titleKey: 'nav.actions.cassa.fondo-conti',
        keywords: ['fondo iniziale', 'saldo iniziale', 'conti', 'carta prepagata'],
        intent: 'open-funds',
      },
      {
        id: 'spesa-ricorrente',
        titleKey: 'nav.actions.cassa.spesa-ricorrente',
        keywords: ['spese ricorrenti', 'canone', 'rate', 'affitto', 'abbonamento'],
        intent: 'new-recurring',
      },
    ],
  },
  {
    id: 'ricevute',
    category: 'soldi',
    titleKey: 'nav.sections.ricevute',
    icon: Receipt,
    keywords: ['registro', 'ricevute emesse', '730'],
    view: 'receipts_config',
    part: 'registry',
    actions: [
      { id: 'nuova', titleKey: 'nav.actions.ricevute.nuova', keywords: ['emetti', 'fai ricevuta', 'ricevuta socio'], intent: 'new-receipt' },
      { id: 'registro', titleKey: 'nav.actions.ricevute.registro', keywords: ['ricevute emesse', '730', 'detrazione'] },
      { id: 'annulla', titleKey: 'nav.actions.ricevute.annulla', keywords: ['annullare', 'storno'] },
      { id: 'esporta-registro', titleKey: 'nav.actions.ricevute.esporta-registro', keywords: ['excel', 'xlsx'] },
      {
        id: 'cartacee',
        titleKey: 'nav.actions.ricevute.cartacee',
        keywords: ['carta', 'cartacea', 'blocchetto', 'a mano', 'importa ricevute'],
        intent: 'open-paper-receipts',
      },
    ],
  },
  {
    id: 'buoni',
    category: 'soldi',
    titleKey: 'nav.sections.buoni',
    icon: Gift,
    keywords: ['buono regalo', 'buoni', 'regalo', 'credito', 'voucher', 'gift card'],
    view: 'vouchers',
    actions: [
      {
        id: 'nuovo',
        titleKey: 'nav.actions.buoni.nuovo',
        keywords: ['emetti buono', 'vendi buono', 'regala'],
        intent: 'new-gift-voucher',
      },
      { id: 'da-usare', titleKey: 'nav.actions.buoni.da-usare', keywords: ['in sospeso', 'credito', 'residuo'] },
      {
        id: 'immagine',
        titleKey: 'nav.actions.buoni.immagine',
        keywords: ['stampa buono', 'grafica', 'sfondo', 'immagine'],
        intent: 'open-voucher-designer',
      },
    ],
  },
  {
    id: 'scadenze',
    category: 'associazione',
    titleKey: 'nav.sections.scadenze',
    icon: CalendarClock,
    keywords: ['calendario', 'termini', 'fisco', 'affiliazione'],
    view: 'deadlines',
    actions: [
      {
        id: 'nuova-scadenza',
        titleKey: 'nav.actions.scadenze.nuova-scadenza',
        keywords: ['promemoria', 'termine'],
        intent: 'new-deadline',
      },
    ],
  },
  {
    id: 'assemblee',
    category: 'associazione',
    titleKey: 'nav.sections.assemblee',
    icon: Landmark,
    keywords: ['governance', 'verbali', 'cariche', 'direttivo'],
    view: 'governance',
    actions: [
      {
        id: 'assemblea',
        titleKey: 'nav.actions.assemblee.assemblea',
        keywords: ['verbale', 'convocazione', 'rendiconto'],
        intent: 'new-assembly',
      },
      {
        id: 'carica',
        titleKey: 'nav.actions.assemblee.carica',
        keywords: ['direttivo', 'presidente', 'consigliere'],
        intent: 'new-role',
      },
    ],
  },
  {
    id: 'bandi',
    category: 'associazione',
    titleKey: 'nav.sections.bandi',
    icon: Award,
    keywords: ['contributi', 'progetti', 'finanziamenti'],
    view: 'grants',
    badge: 'grants',
    actions: [
      {
        id: 'nuovo-bando',
        titleKey: 'nav.actions.bandi.nuovo-bando',
        keywords: ['contributo', 'finanziamento', 'progetto'],
        intent: 'new-grant',
      },
    ],
  },
  {
    id: 'dati-associazione',
    category: 'impostazioni',
    titleKey: 'nav.sections.dati-associazione',
    icon: Building2,
    keywords: ['profilo', 'ente', 'affiliazione', 'codice fiscale', 'configurazione'],
    view: 'backup',
    part: 'association',
    actions: [
      {
        id: 'procedura-guidata',
        titleKey: 'nav.actions.dati-associazione.procedura-guidata',
        keywords: ['configura', 'wizard', 'impostazioni iniziali'],
        intent: 'open-setup-wizard',
      },
      {
        id: 'dati',
        titleKey: 'nav.actions.dati-associazione.dati',
        keywords: ['nome', 'codice fiscale', 'sede', 'ente', 'affiliazione'],
      },
    ],
  },
  {
    id: 'ricevute-email',
    category: 'impostazioni',
    titleKey: 'nav.sections.ricevute-email',
    icon: FileText,
    keywords: ['modelli pdf', 'timbro', 'firma', 'email'],
    view: 'receipts_config',
    part: 'receipt-settings',
    actions: [
      {
        id: 'timbro-firma',
        titleKey: 'nav.actions.ricevute-email.timbro-firma',
        keywords: ['timbro', 'firma presidente'],
        intent: 'open-receipt-stamp',
      },
      {
        id: 'email',
        titleKey: 'nav.actions.ricevute-email.email',
        keywords: ['gmail', 'messaggio'],
        intent: 'open-receipt-email',
      },
      {
        id: 'testi',
        titleKey: 'nav.actions.ricevute-email.testi',
        keywords: ['clausola', 'dicitura', 'intestazione'],
        intent: 'open-receipt-texts',
      },
      {
        id: 'sconti',
        titleKey: 'nav.actions.ricevute-email.sconti',
        keywords: ['sconto', 'dicitura sconto', 'riduzione'],
        intent: 'open-receipt-discounts',
      },
    ],
  },
  {
    id: 'drive-backup',
    category: 'impostazioni',
    titleKey: 'nav.sections.drive-backup',
    icon: HardDrive,
    keywords: ['google drive', 'backup', 'ripristino', 'file locale', 'sincronizzazione'],
    view: 'backup',
    part: 'drive',
    actions: [
      {
        id: 'connetti',
        titleKey: 'nav.actions.drive-backup.connetti',
        keywords: ['google', 'drive', 'gmail', 'permessi', 'accesso'],
      },
      { id: 'ricarica', titleKey: 'nav.actions.drive-backup.ricarica', keywords: ['sincronizza', 'aggiorna'] },
      { id: 'scarica-backup', titleKey: 'nav.actions.drive-backup.scarica-backup', keywords: ['copia di sicurezza'] },
      {
        id: 'ripristina',
        titleKey: 'nav.actions.drive-backup.ripristina',
        keywords: ['punto di ripristino', 'recupera'],
      },
      {
        id: 'file-locale',
        titleKey: 'nav.actions.drive-backup.file-locale',
        keywords: ['json', 'onedrive', 'dropbox'],
      },
    ],
  },
  {
    id: 'anno-archivio',
    category: 'impostazioni',
    titleKey: 'nav.sections.anno-archivio',
    icon: Archive,
    keywords: ['anno attivo', 'chiusura anno', 'archivi'],
    view: 'backup',
    part: 'year',
    actions: [
      {
        id: 'cambia-anno',
        titleKey: 'nav.actions.anno-archivio.cambia-anno',
        keywords: ['anno', 'stagione', 'anno sportivo'],
        intent: 'open-year-picker',
      },
      {
        id: 'chiudi-anno',
        titleKey: 'nav.actions.anno-archivio.chiudi-anno',
        keywords: ['chiusura', 'archivia', 'nuovo anno'],
        intent: 'close-year',
      },
      { id: 'anonimizza', titleKey: 'nav.actions.anno-archivio.anonimizza', keywords: ['privacy', 'dati sanitari'] },
    ],
  },
  {
    id: 'importa-esporta',
    category: 'impostazioni',
    titleKey: 'nav.sections.importa-esporta',
    icon: FileSpreadsheet,
    keywords: ['excel', 'csv', 'importazione', 'esportazione', 'fogli google', 'moduli google'],
    view: 'backup',
    part: 'import-export',
    actions: [
      {
        id: 'esporta-contabilita',
        titleKey: 'nav.actions.importa-esporta.esporta-contabilita',
        keywords: ['excel', 'bilancio', 'xlsx', 'rendiconto'],
      },
      { id: 'importa', titleKey: 'nav.actions.importa-esporta.importa', keywords: ['importazione', 'csv', 'excel'] },
      {
        id: 'modelli-excel',
        titleKey: 'nav.actions.importa-esporta.modelli-excel',
        keywords: ['modello vuoto', 'template'],
      },
      { id: 'fogli-google', titleKey: 'nav.actions.importa-esporta.fogli-google', keywords: ['sheets', 'foglio'] },
    ],
  },
  {
    id: 'azzera',
    category: 'impostazioni',
    titleKey: 'nav.sections.azzera',
    icon: TriangleAlert,
    keywords: ['reset', 'cancella tutto'],
    view: 'backup',
    part: 'reset',
    actions: [
      { id: 'azzera', titleKey: 'nav.actions.azzera.azzera', keywords: ['reset', 'cancella tutto', 'ricomincia'] },
    ],
  },
];

/** Pagina mostrata all'apertura (oggi è il Cruscotto, ora "Andamento"). */
export const DEFAULT_SECTION_ID: SectionId = 'andamento';
/** Dove porta "Vai alle Impostazioni" quando la ricerca non trova nulla. */
export const SETTINGS_ENTRY_ID: SectionId = 'dati-associazione';

export type BottomBarItem = { kind: 'section'; sectionId: SectionId } | { kind: 'quick-income' } | { kind: 'menu' };

/** Barra in basso del telefono (spec §7.2): Oggi · Eventi · + Incasso · Andamento · Menu. */
export const BOTTOM_BAR: readonly BottomBarItem[] = [
  { kind: 'section', sectionId: 'oggi' },
  { kind: 'section', sectionId: 'eventi' },
  { kind: 'quick-income' },
  { kind: 'section', sectionId: 'andamento' },
  { kind: 'menu' },
];

const BY_ID = new Map(SECTIONS.map((s) => [s.id, s]));

export function getSection(id: SectionId): Section {
  const section = BY_ID.get(id);
  if (!section) throw new Error(`Sezione sconosciuta: ${id}`);
  return section;
}

export function sectionsByCategory(): { category: Category; sections: Section[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    sections: SECTIONS.filter((s) => s.category === category.id),
  })).filter((group) => group.sections.length > 0);
}

const LEGACY_TAB_SECTION: Record<NavTab, SectionId> = {
  dashboard: 'andamento',
  cashflow: 'cassa',
  members: 'soci',
  cards: 'tessere',
  events: 'eventi',
  gadgets: 'gadget',
  grants: 'bandi',
  staff: 'staff',
  governance: 'assemblee',
  receipts_config: 'ricevute-email',
  notifications: 'oggi',
  backup: 'drive-backup',
};

/** Le pagine di oggi chiamano ancora onNavigateTab('backup') e simili: qui si traducono in sezioni. */
export function sectionForLegacyTab(tab: NavTab): SectionId {
  return LEGACY_TAB_SECTION[tab];
}

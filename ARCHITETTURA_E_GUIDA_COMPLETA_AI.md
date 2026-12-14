# Documentazione Tecnica, Architetturale e Funzionale Completa — Gestionale Associazioni Apuacamp
**Documento di Specifica Tecnica e Handoff per Sviluppatori Senior e Modelli AI**  
*Creato da Matteo Palazzi — Gestionale Associazioni Apuacamp (ASD Apuacamp) — Licenza Open-Source AGPL-3.0 / EUPL-1.2*

---

## 1. Contesto di Dominio e Obiettivo del Prodotto

**Gestionale Associazioni Apuacamp** è una web-app gestionale multi-associazione nata per **ASD Apuacamp** e generalizzata per qualsiasi **Associazione Sportiva Dilettantistica (ASD)**, **Associazione di Promozione Sociale (APS)** o **Ente del Terzo Settore (ETS)** (affiliata **US ACLI**, **CSEN**, **UISP**, **AICS**, **ASI**, **OPES**, **CSI**, Federazione Sportiva o autonoma, sia con soci minori sia con soci adulti).

### Principi Architetturali Fondamentali
1. **Zero costi di infrastruttura server / database terzi e piena sovranità dei dati (Privacy by Design)**:
   - L'app è una Single Page Application client-side (**React 19 + TypeScript strict + Vite 8 + Tailwind CSS v4**) che utilizza **Google Drive API v3** (con scope ristretto `drive.file`) come database cloud dell'associazione (`database_gestionale_asd.json`), **Google Sheets API v4** per l'esportazione/importazione di fogli di calcolo, **Google Forms API v1** per i moduli d'iscrizione, **Gmail API v1** (`gmail.send`) per l'invio diretto di ricevute/tessere PDF, **IndexedDB per account** come snapshot locale anti-perdita dati e **File System Access API** per lavorare su file `.json` locali (PC / OneDrive / Dropbox).
   - Nessun server esterno riceve o conserva i dati dei soci o della contabilità: tutto resta esclusivamente nel Google Drive dell'account collegato e/o nel file `.json` locale.
2. **Design UX "Progressive Disclosure" (Rivelazione Progressiva)**:
   - Ogni vista mostra a colpo d'occhio i KPI numerici e righe compatte; i moduli di importazione (Excel / Google Form), lo storico ricevute, i pianificatori di spese ricorrenti e le impostazioni avanzate sono racchiusi in cassetti espandibili o modali dedicati caricati in lazy-loading (`React.lazy` + `Suspense`).
3. **Collegamenti Strutturati per ID Univoco**:
   - Tutte le entità sono generate con ID crittografici univoci (`newId(prefix)` basato su `crypto.randomUUID()`) e collegate tramite chiavi esplicite (`memberId`, `bookingId`, `staffId`, `gadgetOrderId`, `receiptId`, `staffPaymentKind`), mantenendo un fallback controllato sul nome solo per i record storici.

---

## 2. Mappa Completa e Reale del Codebase (`src/`)

```text
src/
├── main.tsx                                # Entry point React con <StrictMode>
├── App.tsx                                 # Orchestratore stato, sincronizzazione Drive, conflitti, Undo/Redo, routing /privacy e /termini
├── firebase.ts                             # Inizializzazione Firebase Auth (GoogleAuthProvider) per il flusso OAuth client-side
├── types/
│   └── index.ts                            # Contratto tipi TypeScript (Member, CashTransaction, IssuedReceipt, AssociationProfile, ecc.)
├── data/
│   └── initialData.ts                      # Profilo iniziale neutro (senza dati personali hardcoded) e factory stato vuoto
├── services/
│   └── googleWorkspace.ts                  # Client Google API (googleFetch con timeout/retry, Drive v3, Sheets v4, Forms v1, Gmail v1)
├── utils/
│   ├── storage.ts                          # Definizione AppState, idratazione, archiviazione annuale, serializzazione compatta/indentata
│   ├── migrations.ts                       # Versionamento schema (CURRENT_SCHEMA_VERSION = 2), migrateState idempotente e tassonomie default
│   ├── localDb.ts                          # Persistenza locale su IndexedDB isolata per account (snapshot:<email>) + pulizia al logout
│   ├── localFileStorage.ts                 # Lettura/scrittura diretta su File Locale PC (.json) tramite File System Access API
│   ├── syncOrder.ts                        # Algoritmo puro di controllo concorrenza ottimistico (decideSyncAction)
│   ├── saveQueue.ts                        # Coda serializzata e debounced (createSaveQueue) con flush su visibilitychange/beforeunload
│   ├── ids.ts                              # Generatore ID univoci crittografici newId(prefix) (crypto.randomUUID)
│   ├── dates.ts                            # Gestione date in fuso orario locale (todayIso, parseFlexibleDateToIso, compareIsoDates)
│   ├── sanitize.ts                         # Protezione Formula Injection CSV/Excel, sanitizzazione header email MIME, anonimizzazione dati medici
│   ├── receipts.ts                         # Motore Registro Ricevute (issueProgressiveReceipt, cancelIssuedReceipt, evaluateReceipt730Compliance)
│   ├── staffThresholds.ts                  # Calcolo compensi collaboratori sportivi per staffId e soglie D.Lgs. 36/2021 (5.000 € INPS / 15.000 € IRPEF)
│   ├── memberMatching.ts                   # Matching deterministico soci (1° Codice Fiscale, 2° Nome + Data di nascita, 3° segnalazione omonimi)
│   ├── finance.ts                          # Saldi C/C Bancario, PayPal e Contanti, metodi di pagamento personalizzabili, riparto eventi, sconti
│   ├── duplicates.ts                       # Rilevamento duplicati mirato sui nuovi movimenti (stessa persona + stesso importo entro 7 gg)
│   ├── notifications.ts                    # Scadenzario annuale (Comunicazione INPS & RASD fine mese, Rendiconto, CU, Affiliazione, Bandi, Briefing)
│   ├── recurringExpenses.ts                # Motore Spese Ricorrenti (mensili, bimestrali, trimestrali, semestrali, annue)
│   ├── csvExcelImporter.ts                 # Import/Export XLSX (dynamic import) e CSV, calcolo Tessera 365, parsing risposte Google Form
│   ├── formAndReceiptTemplates.ts          # Rendering Canvas/PDF ricevute (3 layout), quietanze staff, modulo consenso GDPR, compressione immagini
│   ├── digitalCard.ts                      # Generatore Tessera Associativa Digitale PDF/PNG e risoluzione etichette tipologie tessera
│   ├── export.ts                           # Esportazione Excel multi-scheda (.xlsx), archivi annuali, registro ricevute e CSV
│   ├── pageGuides.ts                       # Contenuti della guida contestuale (? Guida) per ciascuna delle 12 sezioni
│   ├── finance.test.ts                     # Test unitari contabilità, sconti, buoni, Tessera 365, duplicati e scadenze
│   ├── sync.test.ts                        # Test unitari decideSyncAction e createSaveQueue
│   ├── migrations.test.ts                  # Test unitari migrazione v1 -> v2, idempotenza, tassonomie default e Member.isMinor
│   ├── receipts.test.ts                    # Test unitari numerazione progressiva ricevute, annullamento e conformità 730
│   ├── staff.test.ts                       # Test unitari compensi staff (esclusione rimborsi, omonimi, soglie 4k/5k/15k, PayPal separato)
│   ├── sanitize.test.ts                    # Test unitari anti-formula injection CSV/Excel, header email, extractGoogleSpreadsheetId, anonimizzazione
│   └── dates.test.ts                       # Test unitari fuso orario locale (todayIso a cavallo della mezzanotte) e normalizzazione date
└── components/
    ├── Sidebar.tsx                         # Barra laterale: Identità ASD, Selettore Anno, Box Google Drive/Gmail, link /privacy, /termini e Wizard
    ├── Header.tsx                          # Barra superiore: Ricerca, Azioni Rapide, Undo/Redo, Stato Sync Drive/File PC, tasto ? Guida
    ├── PageGuideBanner.tsx                 # Banner guida contestuale espandibile e manuale operativo completo
    ├── DashboardView.tsx                   # Pagina Andamento (redesign 2b-3): compone i blocchi di src/trend/ e, in fondo, le scadenze
    ├── CashFlowView.tsx                    # Libro Cassa / Prima Nota, Undo/Redo, Spese Ricorrenti, Export Excel, Allegati Drive
    ├── DuplicateTransactionsModal.tsx      # Finestra verifica ed eliminazione movimenti sospetti duplicati
    ├── SyncConflictModal.tsx               # Risoluzione conflitti di sincronizzazione Local vs Remote e selezione candidato DB Drive
    ├── TransactionDateSelector.tsx         # Selettore data operazione ("Data di Oggi" vs "Data Diversa / Reale")
    ├── MembersView.tsx                     # Pagina Soci: stato e funzioni; testata, filtri ed elenco in src/members/ (redesign 2b-5); vista Rinnovi ancora quella di prima
    ├── MemberDataConsentModal.tsx          # Modulo Riepilogo Dati & Consensi GDPR da firmare (PDF A4 + invio Gmail)
    ├── CardsView.tsx                       # Gestione dedicata Tessere & Coperture assicurative
    ├── DigitalMemberCardModal.tsx          # Editor visuale e generatore Tessera Associativa Digitale (PDF/PNG/Gmail)
    ├── EventsView.tsx                      # Gestione Eventi, Iscritti, Sconti (€/%), Buoni Spesa, Briefing Pre-Evento e Sync Socio/Tessera
    ├── StaffView.tsx                       # Collaboratori Sportivi, soglie D.Lgs. 36/2021 (5k INPS / 15k IRPEF + compensi altre ASD), Quietanze PDF
    ├── GadgetsView.tsx                     # Catalogo Gadget e vestiario, prenotazioni taglie e ricevute
    ├── GovernanceView.tsx                  # Cariche Direttivo, Safeguarding, RSPP, Assemblee e Verbali su Google Drive
    ├── GrantsView.tsx                      # Bandi e Contributi Pubblici con doppia scadenza e allegati su Drive
    ├── NotificationsView.tsx               # Pagina Oggi (redesign 2b-4): avvisi con filtri, risolto/rimandato con Annulla, prossimi eventi e scadenze
    ├── ReceiptConfigView.tsx               # Personalizzazione Modelli Ricevute/Email + Registro Ufficiale Ricevute Emesse/Annullate
    ├── ReceiptModal.tsx                    # Compositore Ricevute/Preventivi multi-voce, controllo 730, emissione progressiva e invio Gmail
    ├── GoogleFormBuilderModal.tsx          # Costruttore Moduli Google personalizzati (Tesseramento, Eventi, Gadget)
    ├── GoogleSignInButton.tsx              # Pulsante connessione/disconnessione account Google
    ├── OnboardingWizardModal.tsx           # Procedura guidata in 4 passi per configurare qualsiasi ASD/APS (Dati, Ente, Tessere, Categorie)
    └── LegalPagesModal.tsx                 # Pagine informative pubbliche /privacy e /termini (accessibili senza login e come modale)
```

---

## 3. Architettura dello Stato (`AppState` in `src/utils/storage.ts`) e Migrazioni (`src/utils/migrations.ts`)

### 3.1 Struttura di `AppState`
Lo stato applicativo è definito in `src/utils/storage.ts`:

```ts
export interface AppState {
  schemaVersion: number;                    // Versione dello schema dati (CURRENT_SCHEMA_VERSION = 2)
  version: number;                          // Contatore monotono incrementato a ogni modifica dei dati di business
  updatedAt?: string;                       // Timestamp ISO dell'ultima modifica
  updatedBy?: string;                       // Email dell'account che ha effettuato l'ultima modifica
  initialFund: number;                      // Fondo iniziale totale dell'anno attivo (Banca + Contanti)
  initialFundBank: number;                  // Fondo iniziale Conto Corrente Bancario
  initialFundCash: number;                  // Fondo iniziale Cassa Contanti
  transactions: CashTransaction[];          // Movimenti Libro Cassa (collegati tramite memberId, bookingId, staffId, gadgetOrderId, receiptId)
  members: Member[];                        // Anagrafica Soci (isMinor: boolean, tessera, salute/allergie, buoni spesa)
  events: EventItem[];                      // Eventi e attività dell'anno attivo
  bookings: EventBooking[];                 // Iscrizioni agli eventi (collegate a memberId)
  staff: StaffMember[];                     // Collaboratori sportivi (con otherAssociationsIncome e payments collegati)
  gadgets: GadgetItem[];                    // Catalogo gadget associativi
  gadgetOrders: GadgetOrder[];              // Prenotazioni gadget
  roles: AssociationRole[];                 // Cariche sociali, Safeguarding, Sicurezza (RSPP)
  assemblies: AssemblyMeeting[];            // Assemblee ordinarie e straordinarie
  grants: GrantItem[];                      // Bandi e progetti di finanziamento
  recurringExpenses: RecurringExpensePlan[];// Piani di spesa ricorrente
  receipts: IssuedReceipt[];                // Registro immutabile delle ricevute emesse/annullate
  archivedYears: ArchivedFiscalYear[];      // Riepiloghi delle annualità archiviate (con driveFileId per i dettagli completi su Drive)
  profile: AssociationProfile;              // Dati istituzionali, associationId, nextReceiptProgressive, tassonomie, metodi pagamento, ignoredDuplicateSignatures
}
```

### 3.2 Versionamento dello Schema e Tabella delle Migrazioni (`migrateState`)
Ogni file JSON salvato su Google Drive, su File Locale PC o in IndexedDB passa attraverso `migrateState(raw, fallbackYear)` in `src/utils/migrations.ts`:

| `schemaVersion` | Descrizione e Trasformazioni Applicate (`migrateState`) |
|---|---|
| **v1 (Legacy / senza `schemaVersion`)** | Stato originario privo di `schemaVersion`, con date in formato misto (`DD/MM/YYYY` o `YYYY-MM-DD`), privo di registro `receipts` e privo di tassonomie esplicite nel profilo. |
| **v2 (`CURRENT_SCHEMA_VERSION = 2`)** | 1. Normalizza tutte le date leggibili in formato ISO `YYYY-MM-DD` (conservando intatte le stringhe non interpretabili per non perdere mai dati storici).<br>2. Inizializza `version` (>= 1), `receipts: []` e `profile.nextReceiptProgressive: {}`.<br>3. Calcola `profile.associationId` tramite `deriveAssociationId(profile)`.<br>4. Popola nel profilo le tassonomie predefinite se assenti (`cardTypes`, `ageGroups`, `cashCategories`, `eventCategories`, `deadlineTemplates`, `deadlinePreset`) e imposta `isMinor: m.isMinor ?? true` su ogni socio.<br>5. Rimuove eventuale `backgroundRawPdfDataUrl` ridondante dalla configurazione della tessera digitale per mantenere leggero il JSON. |

La funzione `migrateState` è **idempotente**: `migrateState(migrateState(raw)) === migrateState(raw)`.

---

## 4. Sincronizzazione Sicura con Google Drive, Conflitti e Backup Automatici

### 4.1 Autenticazione Firebase Auth + Permessi OAuth Ristretti (`drive.file`)
L'autenticazione avviene client-side tramite **Firebase Authentication** (`signInWithPopup` con `GoogleAuthProvider` in `src/firebase.ts` e `src/services/googleWorkspace.ts`) richiedendo esclusivamente i seguenti scope:
- `https://www.googleapis.com/auth/drive.file` (accesso **ai soli file e cartelle creati dall'app**, senza accesso agli altri file personali del Drive dell'utente)
- `https://www.googleapis.com/auth/spreadsheets`
- `https://www.googleapis.com/auth/forms.body`
- `https://www.googleapis.com/auth/forms.responses.readonly`
- `https://www.googleapis.com/auth/gmail.send`

Tutte le chiamate HTTP verso le API Google passano per l'helper centralizzato **`googleFetch`** (`src/services/googleWorkspace.ts`), dotato di:
- Timeout automatico (`AbortController` a 20 secondi).
- Retry con backoff esponenziale (`500 ms`, `1500 ms`, `3500 ms`) sugli errori transitori (`429`, `500`, `502`, `503`, `504`) e sugli errori di rete.
- Intercettazione immediata di `HTTP 401` con pulizia del token scaduto ed emissione dell'evento `AUTH_REQUIRED` che mostra il banner **"Riconnetti Google Drive Ora"**.

### 4.2 Struttura Reale delle Cartelle su Google Drive e Creazione Senza Duplicati
La creazione dell'alberatura `Gestionale ASD` su Google Drive è protetta da un mutex in-process (`ensureStructureInFlightPromise`) e dal salvataggio degli ID cartella in `profile.driveRootFolderId` / `profile.driveSubfolderIds`. Le **7 sottocartelle ufficiali** sono:
1. `01_Anagrafica_Soci_e_Tessere`
2. `02_Contabilita_e_Cassa`
3. `03_Eventi_e_Iscritti`
4. `04_Verbali_Assemblee_e_Governance`
5. `05_Bandi_e_Progetti`
6. `06_Archivio_Annualita_Storiche` (contiene anche i file separati `archivio_<anno>.json`)
7. `07_Backup_Sistema` (contiene il database attivo `database_gestionale_asd.json` e i backup automatici)

### 4.3 Identificazione Univoca del Database (`appProperties`) e Controllo di Concorrenza (`decideSyncAction`)
- Il file `database_gestionale_asd.json` viene scritto con metadati Google Drive `appProperties: { gestionaleAsdDb: '1', associationId }` (vedi regole 9 e 10 della sezione 7).
- La ricerca su Drive filtra per `appProperties`, così file JSON omonimi in altre cartelle non vengono mai confusi con il database dell'associazione. Se esistono più candidati validi, viene mostrato il selettore esplicito in `SyncConflictModal`.
- Al login o alla sincronizzazione, la funzione pura **`decideSyncAction(localState, remoteState, lastSyncedVersion)`** (`src/utils/syncOrder.ts`) confronta `local.version`, `remote.version` e `lastSyncedVersion` (memorizzato in IndexedDB per quello specifico account):
  - `'use-remote'`: il file su Drive è più recente e in locale non ci sono modifiche non sincronizzate.
  - `'push-local'`: lo stato locale ha una versione superiore rispetto a Drive (e `remote.version === lastSyncedVersion`).
  - `'noop'`: versione e `updatedAt` coincidono.
  - `'conflict'`: sia il locale sia il remoto sono avanzati indipendentemente rispetto a `lastSyncedVersion`. Dalla patch S-1 le due versioni vengono **unite in automatico** (vedi sotto); **`SyncConflictModal.tsx`** si apre solo nei casi pericolosi, mostrando data/ora, autore e conteggio record di entrambe le versioni. Prima di applicare la scelta dell'utente, la versione scartata viene salvata automaticamente su Drive come backup `pre-overwrite`.
- **Unione automatica (patch S-1, `src/utils/syncMerge.ts` → `mergeAppStates(base, local, remote)`)**: serve a due persone che lavorano insieme sullo stesso account da dispositivi diversi. La *base* è l'ultima versione di Drive vista da questo dispositivo (`syncBase` nella copia locale in IndexedDB, aggiornata a ogni lettura e salvataggio riuscito; prima dell'uso passa da `parseBackupJSON`, così una base salvata da una versione precedente dell'app non fa sembrare tutto modificato). L'unione si fa record per record (per `id`) e campo per campo:
  - aggiunte dei due lati: tenute tutte; modifiche a campi diversi dello stesso record: tenute tutte;
  - stesso campo dello stesso record cambiato dai due lati: vince la versione con `updatedAt` più recente (a parità, questo dispositivo); l'altra versione completa va nei backup su Drive (`pre-merge`) e compare un avviso con il nome del record e del dato;
  - record eliminato da un lato e modificato dall'altro: **resta**, con un avviso; eliminato da un lato e non toccato dall'altro: eliminato;
  - elenchi senza `id` (es. elenchi di testo) si uniscono come insiemi; oggetti come `profile` campo per campo.
  - Si usa in tre punti di `App.tsx`: salvataggio rifiutato con `REMOTE_CHANGED`, controllo periodico (`decideSaveAction` → `'conflict'`), avvio (`decideSyncAction` → `'conflict'`). Dopo l'unione il risultato viene salvato subito con la nuova versione di Drive; "Annulla/Ripeti" vengono svuotati.
  - **Il popup resta solo se**: non c'è una base (copia locale vecchia, senza `syncBase`), Drive è vuoto mentre qui ci sono dati, l'unione toglierebbe da Drive più di 10 record (`MAX_MERGE_REMOVALS`), oppure i tentativi di unione si ripetono più di 3 volte di fila.
  - Il controllo delle modifiche fatte su altri dispositivi avviene ogni **15 secondi** (`DRIVE_POLL_MS`) e quando la scheda torna visibile.
  - Numeri di ricevuta uguali (es. emessi insieme da due dispositivi): avviso urgente in Oggi ("Due ricevute con lo stesso numero: …"), da correggere a mano in Ricevute (`duplicateReceiptNumbers`).
  - **Rischio residuo**: su Drive il controllo della versione e la scrittura non sono un'unica operazione; se due salvataggi partono nello stesso istante (frazione di secondo) uno dei due può sovrascrivere l'altro. Le versioni precedenti restano nella cronologia delle revisioni di Drive e nei backup.

### 4.4 Coda di Salvataggio Serializzata (`SaveQueue`) e Isolamento Multi-Account in IndexedDB
- **`createSaveQueue`** (`src/utils/saveQueue.ts`): debounce di `2000 ms`, una sola richiesta di upload in volo alla volta (se arrivano nuove modifiche durante un upload, viene accodata un'unica scrittura finale con l'ultimo stato) e `flush()` immediato su `visibilitychange` (`hidden`) e `beforeunload`.
- **Isolamento per account in IndexedDB (`src/utils/localDb.ts`)**: gli snapshot locali sono salvati nella tabella IndexedDB con chiave `snapshot:<email>` (o `snapshot:local` prima del login). La vecchia chiave condivisa `localStorage` (`apuacamp_working_snapshot_v4_latest`) viene migrata e rimossa automaticamente all'avvio per impedire qualsiasi fuga di dati tra account diversi sullo stesso browser.
- **Coordinamento Multi-Tab**: `navigator.locks.request('gestionale-asd-drive-sync', ...)` evita scritture concorrenti tra più schede aperte sullo stesso browser.

### 4.5 Backup Automatici su Google Drive e Archivi Annuali Ibridi
- **Rotazione Backup Automatici (`createDriveBackupSnapshot`)**:
  - Salva snapshot JSON nella cartella `07_Backup_Sistema` con nome `backup_<YYYY-MM-DDTHH-mm-ss>_<motivo>.json` (`daily` una volta al giorno al primo salvataggio, `pre-overwrite`, `pre-import`, `pre-archive`, `pre-reset`, `manual`).
  - Mantiene automaticamente gli ultimi **30 backup** più **1 backup per ciascun mese** degli ultimi 12 mesi, eliminando i più vecchi solo dopo che il nuovo upload è andato a buon fine.
  - Dalla sezione *Backup & Drive* l'utente può consultare l'elenco dei punti di ripristino su Drive e ripristinarne uno con 1 clic.
- **Archivi Annuali Ibridi (`saveArchivedYearFileToDrive` / `loadArchivedYearFileFromDrive`)**:
  - Alla chiusura dell'anno fiscale, l'archivio completo (`transactions`, `members`, `events`, `bookings`, `grants`) viene salvato sia in locale sia in un file dedicato `archivio_<anno>.json` nella cartella Drive `06_Archivio_Annualita_Storiche`, memorizzando `driveFileId` nel riepilogo `ArchivedFiscalYear` per mantenere leggero e veloce il database principale anche dopo 10+ anni di attività.

---

## 5. Regole Contabili, Fiscali e Funzionali Implementate

### 5.1 Registro Ufficiale delle Ricevute (`src/utils/receipts.ts`, `ReceiptModal.tsx`, `ReceiptConfigView.tsx`)
- Ogni ricevuta emessa viene registrata in `appState.receipts` (`IssuedReceipt`) con numero progressivo annuale nel formato **`<ANNO>/R-<NNN>`** (es. `2027/R-001`) gestito da `profile.nextReceiptProgressive[year]`.
- **Separazione Anteprima vs Emissione**: l'apertura di `ReceiptModal` o la generazione di un preventivo non consuma alcun numero progressivo (`Verrà assegnato all'emissione: 2027/R-XXX`). Il contatore avanza **solo** quando l'operatore clicca su **"Emetti Ricevuta (PDF)"** o **"Emetti e Invia via Gmail"**.
- **Ristampa ed Annullamento**: se per un movimento/iscrizione esiste già una ricevuta attiva, il modale la riapre con lo stesso numero senza crearne un duplicato. Nella scheda **Registro Ricevute Emesse** (`ReceiptConfigView.tsx`) è possibile ristampare il PDF, reinviarlo via Gmail, esportare il registro in Excel o **annullare** una ricevuta con motivazione obbligatoria (la ricevuta resta in archivio come `annullata` senza lasciare buchi nella numerazione).
- **Controlli Non Bloccanti Detrazione Fiscale 730 (Art. 15 c. 1 lett. i-quinquies TUIR)**: `evaluateReceipt730Compliance` mostra avvisi gialli informativi (mai bloccanti) se il metodo di pagamento è in `Contanti` (non tracciabile ai fini della detrazione 19%), se manca il Codice Fiscale del pagatore o i dati del ragazzo (5–18 anni), o se l'importo supera € 77,47 ricordando l'imposta di bollo da € 2,00 (con esenzione CONI/RASD per ASD/SSD ex art. 27-bis Tabella Allegato B DPR 642/72).
- **Firma Grafica Etichettata**: quando sulle ricevute o quietanze viene applicata l'immagine della firma del Presidente, viene stampata la dicitura *"Firma grafica del legale rappresentante su documento informatico"* per piena trasparenza giuridica.

### 5.2 Collaboratori Sportivi e Soglie D.Lgs. 36/2021 (`src/utils/staffThresholds.ts`, `StaffView.tsx`)
- Ogni pagamento staff nel Libro Cassa registra `staffId` e `staffPaymentKind: 'compenso' | 'rimborso'`.
- **Esclusione Rimborsi Spese**: i rimborsi spese documentati (`staffPaymentKind === 'rimborso'`) sono esclusi dal calcolo del massimale fiscale/contributivo.
- **Compensi Presso Altre ASD/SSD (`otherAssociationsIncome`)**: poiché le soglie del D.Lgs. 36/2021 sono calcolate sul singolo lavoratore sportivo (cumulando tutti i committenti nell'anno solare), nella scheda di ogni collaboratore è possibile inserire l'importo percepito presso altre associazioni.
- **3 Livelli di Soglia e Avvisi Automatici**:
  1. **Superamento € 4.000,00 (80% della soglia INPS)**: pre-avviso giallo di attenzione.
  2. **Superamento € 5.000,00 (Soglia Contributiva INPS)**: avviso ambra per gli adempimenti contributivi INPS Gestione Separata (24% o 25%, con base imponibile ridotta del 50% fino al 31/12/2027) e comunicazione RASD/Uniemens.
  3. **Superamento € 15.000,00 (Soglia Fiscale IRPEF)**: avviso rosso critico per l'applicazione delle ritenute fiscali IRPEF sulla parte eccedente i 15.000 €.

### 5.3 Saldi Separati: Conto Corrente Bancario, PayPal, Contanti e Conti Personalizzati (`src/utils/finance.ts`)
- **`calculateCashTotals`** mantiene **PayPal separato dal Conto Corrente Bancario**:
  - **Conto Corrente Bancario (`currentBank`)**: `initialFundBank` + entrate/uscite con `Bonifico`, `POS`, `Bancomat`, `Pagam Online` + **uscite pagate tramite PayPal ma addebitate su Carta/Conto Bancario** (`method === 'Paypal'` con `paypalFundingSource: 'bank'` o default).
  - **Saldo Conto PayPal (`currentPaypal`)**: entrate ricevute su PayPal meno uscite pagate attingendo direttamente dal **Saldo PayPal** (`paypalFundingSource: 'paypal_balance'`).
  - **Cassa Contanti (`currentCash`)**: `initialFundCash` + entrate/uscite in `Contanti`.
- Quando si registra un'uscita con metodo `Paypal`, l'interfaccia permette di scegliere lo strumento utilizzato dentro PayPal (**Addebito su Conto/Carta Bancaria [Predefinito]** vs **Saldo PayPal** vs eventuale secondo conto personalizzato configurato dall'associazione in `profile.customPaymentMethods`).

### 5.4 Generalizzazione Multi-Associazione, Soci Adulti e Pagine `/privacy` e `/termini` (Fase 7)
- **Procedura Guidata di Primo Avvio (`OnboardingWizardModal.tsx`)**: permette a qualsiasi associazione di configurare in 4 passi Dati Istituzionali, Ente di Affiliazione (`US ACLI`, `CSEN`, `UISP`, `AICS`, `ASI`, `OPES`, `CSI`, `FSN`, ecc.), Preset Scadenze, Tipologie di Tessera (`profile.cardTypes`), Fasce d'Età (`profile.ageGroups`) e Categorie Cassa/Eventi (`profile.cashCategories`, `profile.eventCategories`).
- **Soci Adulti (`Member.isMinor`)**: per i soci con `isMinor: false` (maggiorenni), i campi del genitore/tutore sono facoltativi e vengono precompilati con nome e CF del socio stesso ai fini delle ricevute; se `profile.hasAdultMembers` è attivo, le etichette *"Bimbo/a"* diventano *"Socio / Partecipante"*.
- **Pagine Pubbliche `/privacy` e `/termini` (`LegalPagesModal.tsx`)**: raggiungibili anche senza login agli URL `/privacy` e `/termini` (o `?page=privacy` / `?page=termini`) per la verifica Google OAuth, oltre che dal footer della barra laterale.

### 5.5 Export (CSV, Excel, Google Sheets) e chiusura dell'anno
- **Apostrofo anti-formula solo nel CSV.** `sanitizeSpreadsheetRows` / `sanitizeSpreadsheetCellString` (apostrofo davanti a `= + - @`) si usano **solo** per i file `.csv`, e nel CSV ogni campo di testo passa da `escapeCsvCell` (tra virgolette). Per Excel (`.xlsx`, SheetJS) e Google Sheets (`valueInputOption: 'RAW'`) si usa `normalizeSpreadsheetRows`: lì il testo è già salvato come testo e l'apostrofo resterebbe visibile (`'+39 349 …`). MAI rimettere `sanitizeSpreadsheetRows` negli export Excel o Sheets.
- **Chiusura dell'anno (`archiveFiscalYearState`).** Crea l'assemblea `ordinaria_rendiconto` "Approvazione Rendiconto Economico-Finanziario <anno chiuso>" con scadenza 30/04 dell'anno nuovo, solo se non ne esiste già una per quell'anno (quella esistente non si tocca). Sposta `accountingGoogleSheetId/Url` nell'archivio dell'anno chiuso e li azzera nel profilo: il Foglio Google dell'anno chiuso non deve mai essere svuotato e riscritto con i dati dell'anno nuovo.

### 5.6 Più associazioni, nessun dato scritto nel codice
- **Mai anni fissi.** Per l'anno predefinito usa `currentYear()` (`src/utils/dates.ts`). Nei selettori dell'anno usa `buildYearOptions(activeYear)`. Nelle date proposte dai moduli usa `nextOccurrenceIso(mese, giorno)` / `upcomingQuarterEnds()`. Nell'assemblea di approvazione usa `approvalAssemblyTitle` / `approvalAssemblyDates` (`src/utils/assemblies.ts`).
- **Mai dati di un'associazione specifica** (saldi, prezzi, nome dell'ente, numeri di tessera). L'ente si ricava da `profile.affiliation` (`affiliationBodyName`, `membershipReceiptSubtitle`, `pendingCardNumberLabel` in `src/utils/affiliation.ts`). Il prezzo delle tessere viene da `profile.cardTypes[].defaultPrice` (`membershipCardPrice`, 0 se non impostato). I saldi dell'anno precedente si prendono da `archivedYears` dell'associazione.
- **Numero tessera non ancora assegnato**: sempre `pendingCardNumberLabel(profile)` (Tessere, rinnovo in Soci, tessera creata da un'iscrizione evento). Mai "In emissione US ACLI" o il nome di un altro ente.
- **Evento nuovo**: i valori proposti vengono da `newEventFormDefaults(profile)` (`src/utils/eventDefaults.ts`): condizioni con l'ente dell'associazione, fasce d'età configurate, luogo vuoto, prezzi e caparra a 0. Mai luoghi o prezzi di un'associazione specifica.
- **Mai valori inventati sui documenti.** Un campo mancante si lascia vuoto o con "-" (es. `{{numero_ricevuta}}`), e una data mancante non si sostituisce con una data finta.

### 5.7 Controllo dei movimenti duplicati (`src/utils/duplicates.ts`)
- **Solo automatico, solo sui movimenti nuovi.** Il controllo parte da solo quando si aggiunge un movimento o se ne importano in blocco (`targetDuplicateTxIds` in `App.tsx`), mai all'avvio, mai su richiesta. Non esistono e non vanno reintrodotti pulsanti di simulazione, movimenti finti di prova o una "scansione di tutto lo storico".
- **Solo movimenti vicini.** L'app usa SOLO `detectDuplicatesForNewTransactions`: ogni movimento nuovo si confronta solo con i movimenti datati entro ±`DUPLICATE_WINDOW_DAYS` (10) giorni. `detectDuplicateTransactions` confronta tutti con tutti: non va chiamata dall'app (con migliaia di movimenti blocca il browser per minuti).
- **Notifiche.** `generateSystemNotifications` riceve i gruppi già trovati (ultimo parametro `duplicateGroups`) e non cerca doppioni da sola. Il parametro `transactions` serve per le soglie dei collaboratori e va passato sempre completo.

### 5.8 Nuovo stile dell'interfaccia (redesign)
Il redesign avanza una pagina alla volta. Le basi comuni sono:
- **Colori, raggi e movimento**: solo in `src/theme/tokens.css` (variabili `--app-*` esposte a Tailwind con `@theme inline`). Classi semantiche: `bg-canvas`, `bg-surface`, `bg-surface-muted`, `border-border` (solo separatori), `border-border-strong` (bordi di campi e controlli), `text-foreground`, `text-muted-foreground`, `bg-primary`/`hover:bg-primary-hover`/`text-on-primary`, `bg-primary-soft`, `bg-primary-soft-strong`, `text-success`/`bg-success-soft`, `text-warning`/`bg-warning-soft`, `text-danger`/`bg-danger-soft`, `text-info`/`bg-info-soft`, `outline-focus`, `rounded-control` (8 px), `rounded-card` (12 px). In `@theme` si aggiungono solo nomi nuovi: mai ridefinire nomi di Tailwind (`--font-sans`, `--font-mono`, `--color-red-500`, `--radius-lg`...), cambierebbero tutte le pagine non ancora convertite.
- **Icone**: solo Lucide e solo tramite `Icon` (`src/ui/Icon.tsx`): `<Icon icon={Check} />`, dimensioni `sm` 16 px e `md` 20 px, tratto 1.75. Senza `label` è decorativa; un'icona senza testo accanto deve avere `label`. Classi di tono sempre scritte per intero in una mappa (Tailwind non vede `text-${tone}`).
- **Testi**: in `src/i18n/it.ts`, letti con `t('area.chiave')` e `tPlural(...)` da `src/i18n/index.ts`. Importi con `formatCurrency`, date con `formatDate`. `formatEuro` di `finance.ts` resta per i documenti.
- **File convertiti**: elencati in `src/ui/convertedFiles.ts`. In questi file solo classi semantiche, `Icon` e testi da `t()`: il test `src/ui/styleGuard.test.ts` blocca colori della tavolozza (`bg-emerald-700`), colori `#hex`, misure tra parentesi quadre (`text-[11px]`), simboli usati come icone (✕ ✓ → ▾...), `font-bold`/`font-extrabold`, spaziature fuori scala (ammesse solo 0, 1, 2, 3, 4, 6, 8, 12, 16) e icone Lucide usate come tag (`<Check />`).
- Quando una pagina viene convertita, aggiungi i suoi file a `CONVERTED_FILES`. **Non togliere mai un file dall'elenco**: se il test segnala una violazione, correggi il file.
- **Componenti comuni** (`src/ui/`). Nelle pagine convertite si usano questi, mai pulsanti, finestre o menu scritti a mano:
  - `Button` (varianti `primary`, `secondary`, `ghost`, `danger`; `icon`, `loading`) e `IconButton` (solo icona, `label` obbligatoria);
  - `Field` (etichetta, suggerimento ed errore collegati al controllo), `Card`, `StatusBadge` (colore + icona + testo, mai solo colore);
  - `EmptyState`, `ErrorState` (con "Riprova"), `Skeleton` (caricamento);
  - `SidePanel` (pannello a destra), `ConfirmDialog` (il focus parte da "Annulla"), `MoreMenu` (menu "Altro" con tastiera): usano il `<dialog>` nativo tramite `useModalDialog`;
  - `ToastProvider` / `useToast().show({ message, undo })`: un messaggio alla volta, circa 5 secondi (`TOAST_DEFAULT_MS`), "Annulla" agisce solo sul messaggio visibile.
- **Galleria di prova**: `e2e/gallery/` monta i componenti per i test nel browser (`e2e/ui-components.spec.ts`, `e2e/navigation-components.spec.ts`). Esiste solo nei test: non va importata dall'app e non entra nel sito pubblicato.
- Le pagine **non ancora convertite** restano come sono: non applicare loro le regole sopra a pezzi.

### 5.9 Navigazione (redesign)
- **Unica fonte**: `src/navigation/sections.ts`. Contiene categorie (`CATEGORIES`), sezioni (`SECTIONS`: id, categoria, titolo, icona Lucide, parole chiave, vista e parte di pagina, numero da mostrare, azioni), la barra in basso del telefono (`BOTTOM_BAR`: Oggi · Eventi · + Incasso · Andamento · Menu) e la corrispondenza con le vecchie schede (`sectionForLegacyTab`).
- **Per aggiungere una pagina** si aggiunge una voce in `SECTIONS`: titolo in `src/i18n/it.ts` (`nav.sections.*`, azioni in `nav.actions.*`), icona, parole chiave per la ricerca, azioni. Menu, ricerca, barra in basso e intestazione la leggono da lì. **Mai** voci di menu o risultati di ricerca scritti a mano.
- **Ricerca delle funzioni** (`src/navigation/search.ts`, `searchFunctions`): cerca pagine e azioni per titolo e parole chiave, senza distinguere maiuscole e accenti, al massimo 8 risultati. Non cerca dati. Solo confronti di testo, mai espressioni regolari costruite da ciò che scrive l'utente.
- **Componenti** (`src/navigation/`): `SectionNav` (menu per categorie, voce attiva con `aria-current="page"`), `BottomBar` (telefono, `no-print`), `FunctionSearch` (casella "Cerca una funzione", schema combobox, Ctrl+K / Cmd+K), `PageHeader` (icona, titolo `h1`, pulsante "?" "Guida della pagina"), `GuidePanel` (guida della pagina in un `SidePanel`, con "Guida completa").
- Il messaggio "Nessuna funzione trovata" usa una zona `aria-live` **senza** `role="status"`: `role="status"` resta solo dei messaggi `Toast`.
- **Struttura dell'app** (`src/navigation/AppShell.tsx`, usata da `App.tsx`): da 1024 px (`useMediaQuery(DESKTOP_QUERY)`) barra laterale fissa con nome, ricerca, `SectionNav`, `AccountBox` e link Privacy/Termini, e intestazione `PageHeader` con `HeaderControls`; sotto i 1024 px intestazione con solo titolo e "?", `BottomBar` e menu (`SidePanel` "Menu") con ricerca, `HeaderControls`, `SectionNav`, `AccountBox`, link. `Sidebar.tsx` e `Header.tsx` non esistono più.
- **Gli id dell'intestazione e dell'account si rendono una volta sola** (`#btn-header-year-picker`, `#btn-header-select-year-<anno>`, `#btn-header-undo`, `#btn-header-redo`, `#btn-header-connect-local-file`, `#btn-header-save-local-file`, `#btn-sidebar-google-login/logout`, `#btn-sidebar-gmail-permissions`): `HeaderControls` e `AccountBox` vanno o nell'intestazione/barra laterale o nel menu del telefono, scelti in base alla larghezza, **mai** duplicati e nascosti con CSS. Lo verifica `e2e/navigation.spec.ts`.
- **Collegamenti delle pagine**: la sezione attiva è `activeSectionId` in `App.tsx`; si cambia solo con `navigateToSection(id)`. Le pagine di prima chiedono ancora una scheda (`setActiveTab('backup')`, `onNavigateTab`...): `navigateLegacyTab` la traduce con `sectionForLegacyTab` (es. `backup` → Drive e backup, `receipts_config` → Ricevute ed email, `cashflow` → Cassa). Eccezioni: `onOpenReceiptsRegistry` → Ricevute (registro); `onNavigateToArchive` e "Anno e archivio" del menu dell'anno → Anno e archivio; `onOpenReceiptCustomizer` / `onOpenFullConfigPanel` → Ricevute ed email.
- **Pagine contenitore**: `BackupView` (`part`: `association`, `drive`, `year`, `import-export`, `reset`) e `ReceiptConfigView` (`part`: `registry`, `receipt-settings`) mostrano una parte per sezione; senza `part` mostrano tutto. Ogni blocco sta in **una sola** parte (`src/components/viewParts.test.tsx`). Il messaggio di stato di `BackupView` compare in cima in ogni parte diversa da `drive`.
- **Comandi dalla ricerca, dalla guida "?" e da "+ Incasso"**: `runIntent` arma `pageRequest` (`{ intent, seq, armed }`), che si spegne a ogni cambio pagina normale, così tornando nella pagina la finestra non si riapre. `new-transaction` apre il modulo nuovo movimento di Cassa (`openNewTransactionSignal`); `new-event` e `new-booking` aprono in Eventi il modulo evento o la nuova iscrizione (`openRequest`; senza eventi, "nuova iscrizione" apre il modulo evento). `runIntent('open-year-picker')` apre il menu dell'anno (sul telefono apre anche il menu).
- **Guida "?" nel formato nuovo**: `src/navigation/guides.ts` (`PAGE_GUIDES`), al massimo 5 righe "Cosa puoi fare qui" per pagina; una riga con `intent` è un pulsante che lancia il comando. Le pagine non ancora convertite non sono in `PAGE_GUIDES` e mostrano la guida di oggi (`getPageGuide`).

### 5.10 Pagine convertite (redesign 2b)
- **Eventi** è convertita a blocchi (2b-1a…2b-1f): ogni blocco è un componente in `src/events/`, nel nuovo stile e in `CONVERTED_FILES`; `EventsView.tsx` tiene stato e funzioni e passa loro le props. Dalla 2b-1f anche `EventsView.tsx` è in `CONVERTED_FILES`: niente più blocchi nello stile di oggi nella pagina (resta separata solo la finestra del Modulo Google, `GoogleFormBuilderModal`, che appartiene a Importa ed esporta).
- **Testata** (`src/events/EventHeader.tsx`, `data-testid="events-header"`): scelta dell'evento (gruppo "Scegli evento", `aria-pressed`), dati dell'evento (`src/events/format.ts`: date per esteso, etichetta della categoria dell'associazione), azione principale "Aggiungi iscritto" (`#btn-events-add-participant`), "Nuovo evento", menu "Altro" con modifica, modello Excel, importa, foglio su Drive, Modulo Google (crea, sincronizza, apri) ed elimina. Il vecchio cassetto "Importa / Google Form & Excel" non esiste più.
- **Elimina evento** cancella anche le sue iscrizioni: `ConfirmDialog` di pericolo ("Elimina evento"), mai `confirm()` del browser.
- **Iscritti** (`src/events/ParticipantsSection.tsx`, `data-testid="events-participants"`): da 1024 px tabella (`ParticipantsTable`, 14 px, scorre dentro il suo riquadro), sotto lista (`ParticipantList`, un pulsante per iscritto); a ogni larghezza la stessa **scheda dell'iscritto** (`ParticipantPanel`, `SidePanel`): bisogni speciali, contatto con "Chiama" (`tel:`), pagamento, tessera, altre azioni. Logica pura in `src/events/participants.ts` (`paymentState`, `participantNeeds` anche per i non confermati, `findBookingMember` prima per `memberId` poi per nome, `telHref`).
- **Id del pulsante tessera** `#btn-event-sync-card-<idIscrizione>`: solo nella **tabella** (la scheda esiste a ogni larghezza, un secondo id sarebbe un doppione).
- **Scheda e finestre sopra la scheda**: la scheda è un `<dialog>` modale. Le finestre di tessera, quota e cassa sono anch'esse `<dialog>` modali (`SidePanel` o `useModalDialog`) e si aprono **sopra** la scheda: i dialog nativi si impilano, Esc chiude solo quello in cima e il focus torna alla scheda. "Ricevuta o preventivo" chiude la scheda, perché la finestra della ricevuta è dell'App e nello stile di oggi: una finestra non `<dialog>` resterebbe dietro la scheda e non si potrebbe cliccare.
- **Ritiro di un'iscrizione** (`App.handleDeleteBooking`): senza movimenti collegati si ritira subito; con movimenti `WithdrawBookingDialog` chiede "Tienili in cassa" (focus) o "Eliminali dalla cassa". Poi il messaggio "Iscrizione di {nome} ritirata" con **Annulla** per 5 secondi (`ToastProvider` in `main.tsx`). Annulla usa `captureBookingRemoval`/`restoreBookingRemoval` (`src/utils/storage.ts`): rimette iscrizione e movimenti alla loro posizione e solo i **collegamenti** di movimenti e ricevute, così le altre modifiche fatte nel frattempo restano. Il messaggio compare solo se `applyAction` ha davvero applicato la modifica (restituisce `true`/`false`).
- **Ordine dei blocchi** di un evento: testata → briefing → iscritti → riepilogo economico → report economico. Il compito di tutti i giorni (chi viene, cosa sapere di lui) viene prima dei numeri.
- **Briefing di sicurezza** (`src/events/EventBriefing.tsx`, `data-testid="events-briefing"`): stessi dati di `generatePreEventBriefings` (solo i **confermati**, e il titolo lo dice). Numeri sempre visibili come badge con icona e testo; dettagli con "Mostra dettagli" (`aria-expanded`). "Inserisci tessera" (nome accessibile "Inserisci tessera di {nome}") apre il pannello della tessera. I testi della tessera (`cardDetails`) sono quelli condivisi con Notifiche.
- **Riepilogo economico** (`src/events/EventSummary.tsx`, `data-testid="events-summary"`): i cinque numeri di `calculateEventFinancials` (Incassato, Costi, Fondo cassa, Per lo staff, Compensi staff). `perStaffShare` è la "quota a testa per gli staff previsti", non una media dei compensi. Se i compensi superano quanto c'è per lo staff compare l'avviso "Compensi oltre il disponibile". Subito sotto c'è il report economico.
- **Report economico** (`src/events/EventReport.tsx`, `data-testid="events-report"`, aperto all'inizio; `#btn-toggle-event-economic-report` lo apre e chiude): tre parti, `EventCosts` (aggiungi un costo, collega una spesa già in cassa, scollega o elimina), `EventReserve` (quota del fondo cassa, salvata uscendo dal campo o con Invio; "Usa il residuo"; conto fino al netto in cassa) ed `EventStaffPay` (compenso individuale; lista con il totale dell'anno). Gli id di oggi dei campi e dei pulsanti restano (inventario EVE-14…19).
- **Moduli nel nuovo stile**: `Field` (etichetta sopra il campo, suggerimento ed errore collegati; `id` facoltativo per conservare gli id) e `CONTROL_CLASS` (`src/ui/Field.tsx`). Gli importi sono campi di testo con `inputMode="decimal"` letti da `readAmount` (`src/events/reportForms.ts`: accetta "45,50" e "€ 12"). I controlli (`validateCost`, `validateStaffPay`) mostrano l'errore sotto il campo e non salvano nulla.
- **Annulla di costi e compensi** (`App.handleRemoveEventTransaction(id, 'unlink' | 'delete')`): subito, con il messaggio e **Annulla** per 5 secondi. "Elimina" usa `captureTransactionRemoval`/`restoreTransactionRemoval` (`src/utils/storage.ts`: rimette il movimento alla sua posizione e ricollega le ricevute ancora libere); "Scollega" ricollega l'evento solo se nel frattempo il movimento non è stato collegato ad altro.
- **Pannelli "Nuovo evento" / "Modifica evento" e "Aggiungi iscritto"** (`src/events/EventForm.tsx`, `src/events/BookingForm.tsx`, dentro un `SidePanel` in `EventsView`): ogni apertura parte dai valori proposti (`newEventForm`, `eventFormFrom`, `newBookingForm`) e il modulo si rimonta; Esc, Chiudi o "Annulla" chiudono senza salvare. Logica pura in `src/events/eventForm.ts` e `src/events/bookingForm.ts`: valori come testo dei campi (importi con la virgola), `validateEvent`/`validateBooking` (errore sotto il campo, focus sul primo errore), conti dell'iscrizione `netPrice`/`withPricing`/`withDeposit` (la caparra non supera il dovuto; quello che si scrive non viene riscritto finché resta entro il dovuto). Il buono spesa compare solo con un socio che ne ha uno e non supera il disponibile. `handleSaveEvent` e `handleCreateBooking` ricevono i valori del modulo e salvano come prima (anagrafica, buono, incasso in cassa). Dopo il salvataggio un messaggio breve (`useToast`). Il tipo di evento viene dalle categorie dell'associazione (`eventCategoryOptions`). Pezzi comuni dei moduli in `src/events/formParts.tsx` (`FormGroup`, `CheckField`, `useFocusFirstError`).
- **Tessera, quota, cassa e omonimi** (redesign 2b-1f):
  - `MemberCardForm` nel pannello "Tessera di {nome}": logica in `src/events/cardForm.ts` (`cardFormFrom`, `withIssueDate`/`withValidity` con la regola della Tessera 365 solo da settembre, `memberFromCard` sopra la scheda esistente, `bookingFromCard`, `cardTransaction`). Id conservati: `#btn-confirm-event-member-sync`, `#input-event-sync-card-number`.
  - `DiscountForm` nel pannello "Quota di {nome}": logica in `src/events/discountForm.ts`. Il buono disponibile è `voucherAvailable` = credito del socio + buono già usato. `voucherDelta` toglie o rende la differenza al socio; `bookingWithDiscount` non fa superare alla caparra il dovuto.
  - `PaymentCashDialog`: "Registrare la caparra/il saldo in cassa?" dopo "Segna … pagato", con focus su "Solo segna pagato". Il movimento è `paymentTransaction` (`src/events/paymentCash.ts`).
  - `HomonymDialog`: dopo un'importazione con più soci omonimi, uno alla volta ("1 di N"); il collegamento è `linkBookingToMember`.
  - In tutti i casi il socio dell'iscrizione si trova con `findBookingMember`, mai con "id **o** nome". Dopo il salvataggio compare un messaggio breve.
- **Richieste dalla ricerca e dalla guida** (`pageRequest` in `App`): "Nuovo evento" e "Aggiungi iscritto" aprono la finestra una volta sola; tornando alla pagina dal menu non si riapre.
- **Accessibilità**: `e2e/events.spec.ts` controlla le parti convertite con axe (`@axe-core/playwright`, installato solo in CI come Playwright) a 1280 e 390 px, e che a 390 px la pagina non scorra in orizzontale.

### 5.11 Cassa (redesign 2b-2)
- **Cassa** si converte a blocchi come Eventi (2b-2a…2b-2d): i blocchi nuovi stanno in `src/cash/` e in `CONVERTED_FILES`; `CashFlowView.tsx` ci entrerà con l'ultimo blocco. Fino ad allora la pagina è mista.
- **Testata** (`src/cash/CashHeader.tsx`, `data-testid="cash-header"`): azione principale "Registra incasso" (`#btn-cashflow-add-transaction`), "Registra spesa" (`#btn-cashflow-add-expense`) e menu "Altro" (`cashMenuItems`): controlla duplicati (`#btn-cashflow-open-duplicates-modal` sulla voce, con `MoreMenuItem.domId`), esporta contabilità Excel, importa (accoda o sostituisci), modello vuoto, Google Sheets (salva/aggiorna, apri), registro ricevute, archivia anno, azzera cassa. Il vecchio cassetto "Importa / Google Sheets & Strumenti" e Annulla/Ripeti della pagina non esistono più: Annulla/Ripeti stanno solo nell'intestazione (T11).
- **Azzera cassa** è distruttiva: `ConfirmDialog` di pericolo ("Azzera cassa"), mai `confirm()` del browser; resta annullabile dall'intestazione. "Importa e sostituisci" resta senza conferma, come prima.
- **Incasso rapido** (spec §7.4 flusso 4): un solo pannello per incassi e spese (`src/cash/TransactionPanel.tsx`, `SidePanel`), con la scelta Entrata/Uscita in alto, quattro campi visibili (Importo, Categoria, Canale, Causale) e "Altri dettagli" (data già con oggi, conto, socio, collaboratore e natura per la categoria Staff, evento). Id conservati: `#input-cashflow-new-amount`, `#select-cashflow-new-event`. Chiuso, il pannello resta nella pagina senza il modulo.
- **Logica pura** in `src/cash/transactionForm.ts`: `newTransactionForm` (categoria e canale dell'ultimo movimento della visita, altrimenti Evento e Bonifico), `withType`/`withMethod` (regola PayPal: entrata → `paypal`, uscita → `paypalExpenseSourceAccount` o `banca`), `validateTransaction` (importo > 0 letto con `readAmount`, causale, data ISO vera), `transactionFromForm` (gli stessi campi del vecchio modulo), `savedMessage`. Nomi leggibili di categorie e canali con `categoryName`/`methodName`; i valori salvati non cambiano.
- **Dopo il salvataggio**: `App.handleAddTransaction` restituisce il movimento creato (o niente se `applyAction` lo rifiuta: il pannello resta aperto con i dati). Compare "Incasso di {importo} registrato" con **Annulla** (elimina proprio quel movimento) e, per gli incassi, **"Emetti ricevuta"** (`ToastOptions.action`), che apre la finestra delle ricevute con il movimento; con due pulsanti il messaggio resta 10 secondi. Il controllo dei duplicati parte come prima.
- **Ricerca**: "Registra incasso" e "+ Incasso" aprono il pannello come incasso, "Registra spesa" come spesa (intent `new-expense`); `CashFlowView` riceve `newTransactionRequest: { kind, seq }`.
- **Menu "Altro"** (`src/ui/MoreMenu.tsx`): si allinea a sinistra quando il pulsante è nella metà sinistra della finestra e non è mai più largo della finestra (sul telefono usciva dallo schermo).
- **Avvisi** (`src/cash/CashNotices.tsx`, 2b-2b): possibili doppi (avviso giallo con il numero, al massimo tre nomi e "Controlla duplicati"; id `#cashflow-duplicate-alert-banner`; chiudendo la finestra dei duplicati sono segnati come controllati e l'avviso sparisce), esito dell'ultima operazione (verde `role="status"` o rosso `role="alert"`, link a Drive, "Chiudi il messaggio") e "fondo riallineato" ("Ho capito" toglie `initialFundMismatchNotice`).
- **Saldi** (`src/cash/CashSummary.tsx`, `section` "Saldi"): saldo attuale con il fondo iniziale, entrate, uscite e saldo per conto (banca, PayPal, contanti, conti personalizzati; negativi in rosso col segno), calcolati da `calculateCashTotals`. Pulsante "Fondo iniziale e conti" (`#btn-cashflow-open-funds`), anche nel menu "Altro" e nella ricerca (intent `open-funds`, prop `fundsRequest`).
- **Fondo iniziale e conti** (`src/cash/FundPanel.tsx`, logica in `src/cash/fundForm.ts`): banca, PayPal e contanti con la virgola (negativi ammessi, vuoto = 0), "Usa i saldi finali del {anno-1}" (`#btn-use-previous-year-closing`, solo con l'archivio dell'anno prima), "Metti a zero banca, PayPal e contanti", altri conti con nome obbligatorio (togliendo un conto con movimenti si avvisa che passano alla banca), totale aggiornato mentre si scrive. **Si salva in un solo passo**: `App.handleSaveFunds(FundValues): boolean` con un solo `applyAction` per fondo, banca, contanti, PayPal e conti personalizzati, così "Annulla" (del messaggio o dell'intestazione) rimette tutto insieme. Se l'app rifiuta la modifica il pannello resta aperto.
- **Movimenti** (2b-2c): `src/cash/LedgerSection.tsx` con `LedgerFilterBar.tsx` (ricerca sempre visibile; sul telefono il resto dietro "Filtri"), `LedgerTable.tsx` (da 1024 px, intestazioni che ordinano con `aria-sort`) e `LedgerList.tsx` (telefono); pezzi comuni in `ledgerRow.tsx`, regole (filtri, ordinamento, totali, date) in `ledger.ts`. Azioni della riga: "Modifica" e il menu "Altre azioni" (ricevuta, associa a un evento, giustificativo su Drive, elimina). **Modifica** nello stesso `TransactionPanel` (`mode="edit"`, id `input-cashflow-edit-*`): `transactionFormFrom` e `transactionUpdatedFromForm` cambiano solo i campi del modulo; `App.handleUpdateTransaction` restituisce `false` se rifiutata. **Elimina senza conferma**: `App.handleDeleteTransaction` / `handleDeleteMultipleTransactions` restituiscono `TransactionRemoval[]` (`captureTransactionRemovals` in `src/utils/storage.ts`) e "Annulla" chiama `App.handleRestoreTransactions` (`restoreTransactionRemovals`: movimenti al loro posto e ricevute ricollegate). Il CSV dei movimenti mostrati è nel menu "Altro".
- **Spese ricorrenti** (2b-2d): `src/cash/RecurringSection.tsx` (riquadro `#cashflow-recurring-expenses-panel`, chiuso all'apertura con `#btn-toggle-recurring-expenses-panel`; totali dell'anno, piani con avanzamento, "Registra la rata del {data}", menu "Altre azioni per {titolo}" con "Registra tutte le rate" ed "Elimina piano", calendario delle rate) e `src/cash/RecurringPanel.tsx` (pannello "Nuova spesa ricorrente": modelli pronti, id `input-recurring-*`, `select-recurring-frequency`, `preset-recurring-6-months`, `btn-save-recurring-expense`; regole in `src/cash/recurringForm.ts`, importi con la virgola, errori in chiaro). Ogni azione mostra un messaggio con Annulla: `App.handleAddRecurringExpense` restituisce piano e rate create, `handleRegisterRecurringOccurrences` i movimenti creati, `handleDeleteRecurringExpense(id, transactionIds?)` un `RecurringRemoval` (`captureRecurringRemoval` / `removeRecurringFromState` / `restoreRecurringRemoval` in `src/utils/storage.ts`) che `handleRestoreRecurringExpense` rimette al suo posto. Ricerca: intent `new-recurring`, prop `recurringRequest`.
- **Finestra dei duplicati** (2b-2d): `src/cash/DuplicatesPanel.tsx`, pannello laterale per tutta l'app (titolo con l'id `duplicate-modal-title`), stesso comportamento di prima: modalità entro 10 giorni / stesso giorno / spento, doppi suggeriti già scelti, "Non è un doppio", "ignora tutti", gruppi ignorati da ripristinare; chiudendo, i gruppi rimasti sono segnati come controllati. Eliminare non chiede conferma: l'esito con Annulla compare **dentro** la finestra (il messaggio in fondo resterebbe dietro) e chiama `App.handleRestoreTransactions`. `SidePanel` accetta un `titleId` fisso.
- **Pagina intera nel nuovo stile**: con la 2b-2d `src/components/CashFlowView.tsx` è nell'elenco dei file convertiti; i testi degli esiti stanno in `it.ts` (`cash.status.*`) e non ci sono più conferme del browser (foglio Google e giustificativo).
- **Prove**: `e2e/cashflow.spec.ts` (incasso da telefono, Annulla, Emetti ricevuta, errori, spesa PayPal, data ed evento, ricerca, sola lettura, menu "Altro", azzera, axe, niente scorrimento orizzontale a 390 px; fondo e conti: salvataggio su Drive, Annulla del messaggio e dell'intestazione, errori, anno precedente, conto tolto, avvisi, esito, ricerca, sola lettura, axe, telefono; movimenti: filtri e ordinamento, CSV, modifica con Annulla, elimina e selezione con Annulla e ricevute ricollegate, associa a un evento, giustificativo, possibile doppio, sola lettura, axe, lista a 390 px; spese ricorrenti: modello, virgola, errori, rate su Drive, registra una e tutte, calendario, elimina piano, sempre con Annulla, ricerca, axe, telefono; finestra dei duplicati: doppi suggeriti, elimina con Annulla nella finestra, riga singola, modalità su Drive, ignora e ripristina, axe).

### 5.12 Andamento (redesign 2b-3)

- **Calcoli** in `src/trend/overview.ts`, solo da funzioni che esistevano già (spec §7.4): `monthlySeries` (12 mesi dell'anno attivo, date ISO e all'italiana; quelle illeggibili contano in `undated` e la pagina lo dice), `focusMonth` (il mese di oggi solo se l'anno è quello di oggi, altrimenti dicembre o gennaio), `pendingCollections` (stessa regola del vecchio Cruscotto), `cardsOverview` (soci per tipo di tessera, tessere pagate in scadenza entro 30 giorni e scadute), `staffOverview` (`calculateStaffAnnualSummary` con le soglie del profilo), `receiptsOverview` (registro dell'anno, le annullate a parte), `topCategories` (`calculateCategoryBreakdown`), `latestTransactions` (per data).
- **Blocchi** in `src/trend/`: `TrendToolbar` ("Esporta contabilità", `#btn-trend-export-excel`, lo stesso Excel della Cassa con messaggio di esito), `TrendSummary` (saldo con i conti, entrate, uscite con la differenza, da incassare), `NewYearNotice` (anno vuoto: modello Excel dei soci e "Vai a Soci"), `MonthlyChart` (barre in `div` con larghezza in percentuale, nessuna libreria di grafici), `CategoryBreakdown`, `MembersOverview`, `StaffOverview`, `ReceiptsOverview`, `RecentTransactions`. `DashboardView.tsx` li compone ed è tra i file convertiti.
- **Scadenze**: dalla tappa 2b-4 il riquadro non è più in Andamento; le più vicine sono in Oggi, tutte nella pagina Scadenze.
- **Ricerca e guida**: azione "Esporta contabilità" della sezione Andamento (intent `export-accounting`, prop `exportRequest`; il file si scarica una volta per richiesta). Guida "?" nel formato nuovo (`PAGE_GUIDES.andamento`).
- **Prove**: `e2e/trend.spec.ts` (schede, mese per mese con date in due formati, categorie, soci, collaboratori vicini alla soglia, ricevute, ultimi movimenti, pulsanti verso le altre pagine, esportazione anche dalla ricerca, anno vuoto, axe, telefono a 390 px).

### 5.13 Oggi (redesign 2b-4)

- **Calcoli e regole** in `src/today/overview.ts`, sopra le funzioni che esistevano già (`generateSystemNotifications`, `filterNotificationsByResolutions`, `generatePreEventBriefings`, `buildCriticalYearDeadlines`, invariate): filtri (`matchesFilter`, `countByFilter`, `visibleCategories`; "Scadenze manuali" comprende gli avvisi con `isCustomDeadline`), `todaySummary` (urgenti, da controllare, saldi delle iscrizioni confermate non pagate), `upcomingEvents` (da oggi in poi, solo con data leggibile), `nearestDeadlines`, `resolvedRecord` / `postponedRecord` (note predefinite di prima) e `withRecord` (mette o toglie un solo record di `notificationResolutions`).
- **Blocchi** in `src/today/`: `TodaySummary`, `AlertList` (filtri con i numeri, righe che si aprono, 20 alla volta), `AlertItem` (descrizione, collegamento, "Segna risolto" con nota, "Rimanda" con data e +7/+15/+30 giorni; id `btn-notif-*`, `input-notif-*` di prima), `ResolvedArchive` ("Riapri", `btn-notif-reopen-<id>`), `UpcomingEvents`, `NextDeadlines`. `NotificationsView.tsx` li compone ed è tra i file convertiti; mostra anche `NewYearNotice` nell'anno vuoto.
- **Annulla**: risolto, rimandato e riapri salvano subito e il messaggio offre "Annulla", che rimette solo il record di quell'avviso sul profilo più recente.
- **Scadenze manuali**: elenco, nuova (anche con il bando collegato), modifica ed elimina sono nella pagina Scadenze (`CriticalDeadlinesWidget`); Oggi porta lì ("Apri Scadenze", "Tutte le scadenze", "Nuova scadenza").
- **Ricerca e guida**: azione "Avvisi risolti e rimandati" di Oggi (intent `open-resolved-alerts`, prop `resolvedRequest`); guida "?" nel formato nuovo (`PAGE_GUIDES.oggi`).
- **Prove**: `e2e/today.spec.ts` (riepilogo, filtri, risolto con nota e Annulla, archivio e Riapri, rimanda di 15 giorni, collegamenti, prossimi eventi e scadenze, ricerca, Andamento senza riquadro, axe, telefono a 390 px).

### 5.14 Soci (redesign 2b-5)

- **Soci** si è convertita in quattro patch (2b-5a…2b-5d): i blocchi nuovi stanno in `src/members/`; dalla 2b-5d anche `MembersView.tsx` è in `CONVERTED_FILES` e tiene solo stato, funzioni e collegamenti (non riceve più `bookings` e `transactions`). Resta da convertire il "Modulo da firmare" (`MemberDataConsentModal`, SOC-19), che arriva con la tappa Tessere e rinnovi.
- **Regole pure** in `src/members/registry.ts`: `filterMembers` (ricerca senza spazi ai lati su nome, codice fiscale, genitore, email, telefono, n° tessera; tessera; gruppo; 11 stati), `MEMBER_SORT_OPTIONS` e `nextMemberSort` (11 campi), `membersNeedingRenewal` (tutti i soci con stato della tessera diverso da "Attiva", vedi `cardStatus`), `cardTypeCounts`, `tessera365Count`, `visibleSlice` con `MEMBERS_PAGE_SIZE = 50`.
- **Testata** (`src/members/MembersHeader.tsx`, `data-testid="members-header"`): "Nuovo socio" (`#btn-members-new-member`, apre il modulo nel pannello dalla 2b-5c), "Rinnovi ({n})" (`#btn-members-open-renewals`; dalla 2b-6a porta a Tessere e rinnovi con "Da rinnovare", vedi §5.15) e menu "Altro" (`membersMenuItems`): Modulo Google soci, importa da Excel, modello vuoto, esporta CSV, apri il foglio su Drive, tessera digitale (`#btn-open-digital-card-designer`), svuota l'anagrafica. Il vecchio cassetto "Importa" non esiste più.
- **Modulo Google soci** (`src/members/MembersFormPanel.tsx`, `SidePanel`): link al modulo, id del modulo (`#input-members-google-form-id`), "Sincronizza le risposte" e "Personalizza e crea il modulo" (apre `GoogleFormBuilderModal`; resta la conferma del browser prima di creare il modulo). Il pannello si chiude alla fine della sincronizzazione o con un errore, così il messaggio si vede.
- **Svuota l'anagrafica**: `ConfirmDialog` di pericolo ("Svuota anagrafica"), poi `onImportMembers([], 'replace')` come prima.
- **Messaggi** (`src/members/MembersStatus.tsx`): verde `role="status"`, rosso `role="alert"`, "Chiudi il messaggio"; testi in `it.ts` (`members.messages.*`). La copia del codice fiscale mostra un messaggio breve (`useToast`).
- **Elenco** (`src/members/MembersSection.tsx`, `data-testid="members-registry"`): `MembersFilterBar` (ricerca `#input-members-search` sempre visibile; tessera, gruppo, stato `#select-members-status-filter` e ordine `#select-members-sort`, sul telefono dietro "Filtri ({n})"), da 1024 px `MembersTable` (cinque colonne, così a 1280 px si vede tutto: Socio con gruppo e note, Genitore e contatti, Tessera, Quota e modulo, Azioni ferma a destra; intestazioni che ordinano con `aria-sort`), sotto `MembersList`; 50 soci alla volta con "Mostra altri"; vuoto con "Aggiungi socio" e "Importa da Excel", filtri senza risultati con "Togli i filtri"; in fondo Tessera 365 e i soci per tipo di tessera.
- **Riga** (`src/members/memberRow.tsx`): quota pagata, email di conferma, mail per la firma (`#btn-toggle-form-email-<id>`) e modulo firmato (`#btn-toggle-form-signed-<id>`) sono pulsanti con nome "{stato}, {nome}"; codice fiscale con "Copia"; note (allergie, condizioni, senza consenso foto). Azioni: il nome e l'icona "Apri la scheda di {nome}" (`#btn-member-quick-info-name-<id>`, `#btn-member-quick-info-<id>`, aprono la scheda del socio), l'icona "Modifica {nome}" e il menu "Altre azioni per {nome}" (rinnova tessera, emetti ricevuta, modulo da firmare `#btn-member-consent-pdf-<id>`, tessera digitale `#btn-member-digital-card-<id>`; sul telefono anche i quattro stati).
- **Scheda del socio** (2b-5b, `src/members/MemberPanel.tsx`, `SidePanel` con il nome come titolo; contenuto `#member-quick-info-modal`): quattro parti (Socio, Tessera e quota, Genitore e contatti, Modulo e consensi) con gli stessi dati del vecchio popup, copie con messaggio breve, **"Chiama"** (`tel:` con `telHref` di Eventi) e **"Scrivi"** (`mailto:`) grandi in cima alla scheda, stati che si cambiano con un clic (senza gli id `btn-toggle-form-*`, che restano solo nella tabella). Azioni in fondo (`memberPanelActions`): Modifica, Rinnova tessera, Emetti ricevuta, Modulo da firmare, Tessera digitale, Elimina socio; ognuna chiude la scheda.
- **Elimina socio** (`App.handleDeleteMember`): subito, con "{nome} eliminato dall'anagrafica" e **Annulla** per 5 secondi. `captureMemberRemoval` / `restoreMemberRemoval` (`src/utils/storage.ts`) rimettono il socio alla sua posizione e solo i collegamenti `memberId` di movimenti, iscrizioni, ordini gadget e ricevute ancora presenti e liberi; il `relatedMemberName` scritto dall'eliminazione si toglie solo se è ancora il nome del socio. La finestra "Modifica" di prima tiene la sua conferma fino alla 2b-5c ma passa dallo stesso `handleDeleteMember`.
- **Nuovo socio e Modifica socio** (2b-5c, `src/members/MemberForm.tsx` in un `SidePanel`, titoli "Nuovo socio" / "Modifica {nome}"): un solo modulo in quattro gruppi (Socio, Genitore o tutore, Tessera e quota, Modulo, salute e buono) con tutti i campi delle due finestre di prima, più il codice fiscale del genitore anche nel nuovo socio. Regole pure in `src/members/memberForm.ts`: `newMemberForm`, `memberFormFrom`, `withAdult` (adulto → gruppo "Adulti"), `withIssueDate` / `withValidity` (scadenza ricalcolata; Tessera 365 solo con emissione da settembre a dicembre), `validateMemberForm` (nome obbligatorio, importi con la virgola, non negativi; errori sotto i campi e focus sul primo), `memberFromForm` (adulto senza genitore → genitore = socio; per il nuovo socio la 365 solo se possibile e la scadenza vuota calcolata; la modifica conserva storico tessere e altri campi; mail per la firma → data di invio), `newMemberTransaction` (movimento "Tessere" solo se pagata, scelto e quota > 0, stessa causale). Salvando: messaggio breve al posto della striscia; la modifica aggiorna anche il Foglio Google collegato. Il nuovo socio parte sempre da un modulo vuoto. Rinnovo, modulo da firmare, ricevuta ed elimina stanno nella scheda e nella riga, non più nel modulo.
- **Rinnova tessera** (2b-5d, `src/members/RenewCardForm.tsx` in un `SidePanel` "Rinnova la tessera di {nome}", al posto della finestra "Nuova Tessera / Rinnovo"): tessera attuale in cima, poi due gruppi (Nuova tessera: data di emissione, numero, formula, copertura; Quota e cassa: quota pagata, registra l'incasso, quota, canale, data dell'incasso) con gli stessi campi di prima; la nuova scadenza è calcolata e scritta sotto la formula. Regole pure in `src/members/renewal.ts`: `renewalFormFor` (365 se l'emissione lo permette, quota da `membershipCardPrice`), `withRenewalIssueDate`, `renewalExpiry`, `validateRenewal` (data obbligatoria; quota valida solo se si registra l'incasso), `renewedMember` (la tessera precedente va nello storico solo se aveva un numero; numero vuoto → «In emissione…»; email di conferma da rimandare), `renewalTransaction` (movimento "Tessere" solo se pagata, scelto e quota > 0, stessa causale di prima). Salvando: messaggio breve "Tessera di {nome} rinnovata fino al {data}" e aggiornamento del Foglio Google collegato, come prima.
- **Vista Rinnovi**: la vista della 2b-5d (`MembersRenewals.tsx`) è stata tolta nella 2b-6a; i rinnovi stanno solo in Tessere e rinnovi (§5.15). Lo stato della tessera resta `cardStatus` (`renewal.ts`, nell'ordine: Senza tessera, Scaduta, Da pagare, Senza scadenza, In scadenza entro 60 giorni, Attiva; dalla 2b-6a anche il numero «da mandare» conta come senza tessera).
- **Ricerca e guida**: azioni "Nuovo socio" (intent `new-member`), "Modulo Google soci" (`open-members-form`) ed "Esporta soci in CSV" (`export-members`); `MembersView` riceve `memberRequest` e applica ogni richiesta una volta sola. Guida "?" nel formato nuovo (`PAGE_GUIDES.soci`).
- **Prove**: `e2e/members.spec.ts` (testata e menu, filtri e ordine, stati della riga su Drive e copia del codice fiscale, 50 alla volta, Rinnovi, Modulo Google e svuota, ricerca, axe, telefono a 390 px; scheda del socio con copie, stato su Drive, Esc, Modifica, elimina con Annulla e movimento ricollegato, axe, "Chiama" e "Scrivi" sul telefono; nuovo socio con errori in chiaro, adulto e incasso su Drive, modulo vuoto alla riapertura, modifica dalla riga su Drive, pannello a tutto schermo sul telefono con axe; "Rinnovi (n)" porta a Tessere con "Da rinnovare", rinnovo con numero, storico e incasso su Drive, axe del pannello, pannello a tutto schermo sul telefono); `e2e/affiliation-residui.spec.ts` rinnova dal nuovo pannello.

---

### 5.15 Tessere e rinnovi (redesign 2b-6a)

- **Una sola vista dei rinnovi (T7):** è la pagina Tessere e rinnovi (`src/components/CardsView.tsx`, in `CONVERTED_FILES`; tiene solo stato, pannelli e collegamenti). "Rinnovi ({n})" di Soci e l'azione "Rinnova tessera" della ricerca (intent `cards-to-renew`) aprono la pagina con lo stato "Da rinnovare"; `CardsView` riceve `cardsRequest` e applica ogni richiesta una volta sola.
- **Regole pure** in `src/cards/cardsRegistry.ts`: `cardsStats` (Attive e in regola {n} su {totale}, Tessere 365, Iscritti alle attività da rinnovare, Non attivi quest'anno: stesse regole di prima), `enrolledBookings` (iscrizioni confermate per `memberId` o per stesso nome senza spazi e maiuscole), `filterCards` (copertura, stato tra `CARDS_STATUS_FILTERS`, ricerca su socio, genitore e numero di tessera; ordine con le 11 voci di Soci, predefinito Nome A→Z). Coperture e fasce d'età vengono da `src/members/options.ts` (`cardTypeOptions`, `ageGroupOptions`), condivise con Soci.
- **Testata** (`src/cards/CardsHeader.tsx`, `data-testid="cards-header"`): "Nuova tessera" (`#btn-cards-new-card`) apre il pannello "Nuovo socio" di Soci (`MemberForm`, causale "Nuova Tessera …"); menu "Altro": "Modello della tessera digitale" (finestra condivisa `DigitalMemberCardModal`) e "Vai all'anagrafica dei soci".
- **Numeri** (`src/cards/CardsSummary.tsx`, `data-testid="cards-summary"`), **filtri** (`src/cards/CardsFilterBar.tsx`: `#input-cards-search` sempre visibile; copertura, stato `#select-cards-status` e ordine `#select-cards-sort`, sul telefono dietro "Filtri ({n})").
- **Elenco** (`src/cards/CardsList.tsx`, dentro `data-testid="cards-registry"`): da 1024 px tabella (Socio con "Iscritto a {n} attività" e genitore; Tessera con copertura, 365, numero, scadenza e tessere precedenti; Stato con `CardStatusBadge` da `cardStatus`; Azioni), sotto lista; 50 alla volta con "Mostra altri"; vuoto con "Nuova tessera", filtri senza risultati con "Togli i filtri". Azione della riga: "Assegna numero" (`#btn-card-assign-<id>`) se manca il numero, altrimenti "Rinnova" (`#btn-card-renew-<id>`); icona "Modifica la tessera di {nome}" (`#btn-card-edit-<id>`); menu "Altre azioni per {nome}" con tessera digitale ed emetti ricevuta (sul telefono anche "Modifica tessera").
- **Modifica tessera / Assegna numero** (`src/cards/CardEditForm.tsx` in un `SidePanel` "Modifica la tessera di {nome}"; regole in `src/cards/cardEdit.ts`): numero, copertura, formula (365 solo se l'emissione lo permette), data di emissione obbligatoria, scadenza ricalcolata ma scrivibile a mano, quota pagata, "Archivia la tessera precedente ({numero})" facoltativo, incasso in cassa facoltativo (spento) con quota, canale e data. `editedCard` mette la tessera precedente nello storico solo se scelto e se aveva un numero; numero vuoto → «In emissione…». `cardEditTransaction`: movimento "Tessere" con la causale di prima "Quota Tessera {copertura} ({Tessera 365|Solare}) - {nome}". Messaggio breve "Tessera di {nome} aggiornata".
- **Rinnova**: lo stesso pannello di Soci (`RenewCardForm`, §5.14), senza aggiornare il Foglio Google (come prima in Tessere).
- **Guida "?"** nel formato nuovo (`PAGE_GUIDES.tessere`, 4 righe; "Da rinnovare" apre lo stato).
- **Prove**: `e2e/cards.spec.ts` (testata, numeri e menu; da Soci a "Da rinnovare" con filtri, ricerca e "Togli i filtri"; "Assegna numero" con incasso su Drive; "Rinnova" con storico e movimento; "Nuova tessera"; ricerca delle funzioni; axe della pagina e del pannello; telefono a 390 px senza tabella e senza scorrimento, pannello a tutto schermo); test di resa in `src/cards/cards.render.test.tsx`, regole in `cardsRegistry.test.ts` e `cardEdit.test.ts`.
- **Resta da convertire**: la finestra della tessera digitale (tappa Impostazioni). Il "Modulo da firmare" è convertito con la patch 2b-6b (§5.16).

### 5.16 Modulo da firmare (redesign 2b-6b, SOC-19)

- **Pannello laterale** `src/members/ConsentPanel.tsx` ("Modulo da firmare di {nome}", in `CONVERTED_FILES`), aperto da Soci (menu "Altre azioni per {nome}" › "Modulo da firmare", `#btn-member-consent-pdf-<id>`, e scheda del socio). La vecchia finestra `MemberDataConsentModal.tsx` non esiste più.
- **Anteprima = PDF**: `renderMemberSummaryConsentJpeg` (`src/utils/formAndReceiptTemplates.ts`) disegna il modulo A4 (1240×1754) e restituisce l'immagine JPEG; `generateMemberSummaryConsentPdfBlob` la mette nel PDF. Il pannello mostra la stessa immagine: anteprima, PDF scaricato, stampa e allegato Gmail sono identici.
- **Stampa**: `printDocumentImage` (`src/utils/printImage.ts`) mette l'immagine in una pagina A4 senza margini dentro il riquadro invisibile `#print-frame` (riusato) e apre la stampa del browser: si stampa solo il modulo, non la schermata.
- **Stato del modulo**: caselle "Email per la firma inviata" (con "Inviata il {data}") e "Modulo firmato e archiviato", salvate subito (`withFormEmailSent`, `withFormSigned`, stesse regole del menu della riga).
- **Invio con Gmail** (`src/members/ConsentEmailForm.tsx`, regole in `src/members/consentForm.ts`): email del genitore obbligatoria con la @ (`validateConsentEmail`), oggetto e messaggio dal modello `modulo_iscrizione_da_firmare` compilato (`consentEmailDraft`), allegato `Riepilogo_Dati_e_Consensi_<nome>_<anno>.pdf`. Sessione scaduta → nuovo accesso Google e un secondo tentativo, come prima. Riuscito: `afterConsentEmailSent` (email del genitore, inviata, data di oggi) e messaggio breve; non riuscito: errore nel pannello, testi conservati.
- **Modello per tutti i soci**: "Modifica il modello per tutti i soci" → oggetto e testo con le variabili; `withConsentTemplate` cambia solo quel modello in `profile.emailTemplates`.
- **Prove**: `e2e/consent.spec.ts` (riga e scheda; caselle su Drive; download del PDF; stampa; email obbligatoria, invio con allegato PDF e socio aggiornato; errore di Gmail e secondo invio; modello salvato su Drive; axe; telefono a tutto schermo); finto Gmail in `e2e/fake/fakeGoogle.ts` (`window.__drive.gmail`, `?gmailFail=1`); test di resa in `src/members/consent.render.test.tsx`, regole in `consentForm.test.ts` e `src/utils/printImage.test.ts`.

### 5.17 Correzioni C-1 (richieste del 14/12/2026)

- **Tessere da saldare** (`src/cards/cardsRegistry.ts`): `settleEvents(socio, contesto, oggi)` con `SettleContext = { bookings, events, staff, transactions }`. Una tessera scaduta, senza numero o da pagare conta solo se il socio partecipa (iscrizione confermata, oppure compenso da staff registrato con `staffId` e `relatedEventId`, stesso nome del socio) a un evento non annullato che è: **non concluso**, oppure **concluso** ma con la tessera non valida l'ultimo giorno dell'evento. «Concluso» = stato `concluso` o ultimo giorno già passato. Un'iscrizione a un evento che non esiste più non conta. La regola vale per Andamento («N tessere da saldare», `cardsToSettle`), Tessere (numero e filtro «Iscritti alle attività da rinnovare») e avvisi «tessere» di Oggi (sezione 5 di `generateSystemNotifications`; «in scadenza entro 30 giorni» solo con un evento non concluso).
- **Ultimi movimenti** (`latestTransactions(transazioni, anno, oggi)`, `src/trend/overview.ts`): solo l'anno mostrato, date illeggibili escluse; nell'anno in corso niente movimenti con data futura.
- **Socio scrivendo il nome** (`src/members/MemberPicker.tsx`, regole in `src/members/memberSearch.ts`): in «Aggiungi iscritto» il menu a tendina è sostituito da un campo con suggerimenti (combobox, fino a 8): ogni parola scritta è l'inizio di una parola del nome del socio o del genitore, senza accenti né maiuscole; frecce, Invio, Esc (il primo Esc chiude i suggerimenti, il secondo la finestra); «Togli il socio scelto» torna a un nuovo partecipante.
- **Date 15/05/2027**: tutte le date che si leggono passano da `formatIsoToDisplay` (`src/utils/dates.ts`), anche `formatEventDate` e `formatItalianShortDate`; ricevute stampate, modulo da firmare, avvisi di Oggi, scadenze, Staff, Gadget, Governance, testo del modulo Google dell'evento. I dati salvati non cambiano; i nomi dei file restano con AAAA-MM-GG; `toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })` dove serve la data di oggi.
- **Prove**: `e2e/corrections-c1.spec.ts`; test in `cardsRegistry.test.ts`, `src/utils/notificationsCards.test.ts`, `src/trend/overview.test.ts`, `src/members/memberSearch.test.ts`, `src/events/format.test.ts`, `src/cards/cardEdit.test.ts`.

### 5.18 Pacchetto D-1 (iscrizioni dal modulo Google, Ricevute 2b-7, articoli gadget)

- **Iscrizioni dal modulo Google** (`src/events/formImport.ts`, hook `src/events/useFormAutoImport.ts`): chi compila il modulo Google di un evento diventa iscritto da solo. `importFormResponses(stato, eventId, righe)` crea un'iscrizione con id stabile `bk-form-<evento>-<risposta>` e ricorda ogni risposta letta in `EventItem.formResponseIds`: una risposta già letta non torna, nemmeno se l'iscritto è stato tolto a mano. Salta eventi annullati, risposte già viste, soci o nomi (senza accenti né maiuscole) già iscritti. Se il nome corrisponde a più soci l'iscritto resta senza socio collegato. L'import automatico gira solo con Google collegato, scheda con permesso di scrittura e Drive pronto: la prima volta 5 s dopo l'avvio (`FORM_IMPORT_START_DELAY_MS`), poi ogni 10 minuti e 500 ms dopo l'apertura di Eventi, mai a meno di 2 minuti dalla volta precedente. Si ferma durante il caricamento da Drive (`isHydratingFromDriveRef`), altrimenti il salvataggio verrebbe saltato. Riguarda gli eventi con `googleFormId`, non annullati e non conclusi; con sessione Google scaduta si ferma senza errori. «Sincronizza risposte» usa la stessa regola. `keepFormResponseIds` unisce gli id quando si salva una copia vecchia dell'evento.
- **Ricevute** (`src/receipts/ReceiptsSection.tsx` e vicini, regole in `src/receipts/receiptsRegistry.ts`): pagina convertita. In alto il riepilogo (emesse, annullate, totale, prossimo numero) e gli avvisi sui numeri mancanti; «Nuova ricevuta» e menu «Altro» (esporta registro, formato numerazione e regole 730, modelli e impostazioni). Il registro ha ricerca (numero, nome, codice fiscale, causale), anno e stato, 50 righe per pagina; al computer è una tabella, al telefono un elenco. Su ogni riga: «Riapri PDF» e menu con reinvio email, PDF su Drive e «Annulla ricevuta». L'annullamento chiede il motivo in un pannello; il messaggio che segue ha «Annulla» per rimetterla emessa. «Nuova ricevuta» apre un pannello: per un socio (campo di ricerca) oppure da un incasso in cassa ancora senza ricevuta (al massimo 8, con ricerca). Poi si apre la solita finestra di emissione. Non esiste la ricevuta «in bianco» senza socio né incasso. Modelli email, timbro e firma restano in Impostazioni (`ReceiptConfigView part="receipt-settings"`).
- **Articoli gadget** (`src/gadgets/GadgetItemPanel.tsx`, regole in `src/gadgets/gadgetItemForm.ts`): ogni articolo del listino ha la matita «Modifica <nome>» che apre un pannello laterale con nome, categoria, prezzo, pezzi in magazzino e varianti. Lo stesso pannello serve per «Aggiungi articolo». «Elimina l'articolo» lo toglie subito; il messaggio che segue ha «Annulla» e lo rimette al suo posto. Gli ordini già fatti non cambiano.
- **Prove**: `e2e/pacchetto-d1.spec.ts`; test in `src/events/formImport.test.ts`, `src/receipts/receiptsRegistry.test.ts`, `src/receipts/receipts.render.test.tsx`, `src/gadgets/gadgetItemForm.test.ts`, `src/gadgets/gadgets.render.test.tsx`.

## 6. Suite di Test Unitari e Verifica Build (`npm run check`)

Tutta la logica pura è verificata da test unitari (`*.test.ts` e `*.test.tsx` dentro `src/`), eseguibili con:

```bash
npm test          # Esegue tsx --test "src/**/*.test.ts" "src/**/*.test.tsx" (tutti i test unitari in src/)
npm run typecheck # Esegue tsc --noEmit (TypeScript strict mode, noUnusedLocals, noUnusedParameters)
npm run build     # Esegue vite build con code-splitting multi-chunk
npm run check     # Esegue in sequenza typecheck + test + build (usato anche dalla CI GitHub Actions)
```

---
## 7. Regole anti-cancellazione dei dati e test automatici della sincronizzazione (`e2e/`)

A dicembre 2026 l'accesso da due dispositivi ha svuotato il database su Google Drive. Le correzioni (commit `5bbcd4f` e `2452e39`) si basano su queste regole. **Ogni modifica al codice DEVE rispettarle:**

1. **Nessuna scrittura su Drive prima della lettura.** Dopo il login nessun salvataggio parte finché il database non è stato letto da Drive con successo (`driveReadyRef` / `markDriveReady`). Fino ad allora l'interfaccia è bloccata dall'overlay `#drive-loading-overlay`.
2. **Mai scrivere "alla cieca".** `saveLiveDatabaseToDrive` riceve sempre l'ID file noto e la versione attesa (`expectedDriveVersion`); altrimenti rifiuta (`REMOTE_UNVERIFIED`).
3. **Mai sostituire un database pieno con uno vuoto** senza conferma esplicita (`EMPTY_OVERWRITE_BLOCKED`, conflitto aperto se il remoto è vuoto e il locale no).
4. **Una copia locale vecchia non è una modifica.** Solo le azioni reali dell'utente prima del login (`guardEdit`) contano come modifiche; i dati inseriti prima del login non vengono mai uniti a un Drive già pieno, ma salvati come backup `pre-login-local`.
5. **Applicare i dati di Drive annulla i salvataggi in coda** (`cancelPending` in `applyRemoteStateLocally`).
6. **Sovrascrivere Drive con una versione più vecchia o più piccola** richiede di digitare `SOVRASCRIVI` in `SyncConflictModal`.
7. **La coda di salvataggio non deve mai bloccarsi** (`src/utils/saveQueue.ts`): il riferimento al ciclo attivo si azzera solo in `.finally`, e un timer che scatta senza nulla da salvare non avvia cicli. Una modifica fatta durante un salvataggio deve essere salvata, e anche tutte quelle successive.
8. **Gli aggiornamenti in background** (es. collegamento del PDF di una ricevuta dopo il caricamento su Drive) modificano solo i propri campi sulla versione ATTUALE dei dati (`handleUpdateReceiptDriveLink`), senza creare passi di "Annulla" e senza riscrivere record presi da una copia vecchia.
9. **Il database si cerca solo dove deve stare.** `loadLiveDatabaseFromDrive` cerca il file per `appProperties` (`gestionaleAsdDb`) o, per i file vecchi, per nome esatto SOLO dentro `Gestionale ASD` e `Gestionale ASD/07_Backup_Sistema`. **MAI** ripiegare su backup (`Backup_Apuacamp*`, `Database_ASD*`, `backup_*`) o su file omonimi altrove: un backup diventa il database solo se l'utente lo ripristina dalla pagina Backup. I file vecchi vengono etichettati con l'`associationId` scritto dentro il file, mai con quello della copia locale.
10. **`associationId` è univoco e non cambia.** Un ID già salvato resta invariato. Se manca, o è un segnaposto (`asd-apuacamp`, `la-tua-a-s-d`), si ricava dal codice fiscale o si genera con `generateAssociationId()` (`asd-<uuid>`). MAI ricavarlo dal nome dell'associazione.
11. **Una sola scheda alla volta modifica i dati** (Web Locks, lock `gestionale-asd-writer` tenuto per tutta la vita della scheda). Le altre schede mostrano `#other-tab-overlay` con "Usa questa scheda" (`steal: true` + ricaricamento) e non scrivono nulla: né Drive (`READ_ONLY_TAB`), né IndexedDB, né file, né caricano da Drive. MAI rimuovere questi controlli (`isReadOnlyTab`).
12. **Gli errori di salvataggio locale si mostrano** (`subscribeLocalDbWriteStatus` → banner `#local-db-error-banner`). La data dell'ultimo backup giornaliero è salvata a parte (`gestionale_asd_last_daily_backup:<email>` in localStorage), non dentro la copia locale dei dati.
13. **Le modifiche di due dispositivi si uniscono, non si sceglie** (patch S-1, sezione 4.3). L'unione non elimina mai un record modificato dall'altro lato, non toglie da Drive più di 10 record senza chiedere (`MAX_MERGE_REMOVALS`) e mette sempre nei backup (`pre-merge`) la versione che perde su un dato cambiato dai due lati. MAI applicare i dati di Drive o unire senza aggiornare la base (`syncBaseRef` / `saveSyncBase`).

### Test automatici (`npm run test:e2e`)
La cartella `e2e/` contiene 18 test Playwright che avviano l'app vera con un **finto Google Drive in memoria** (`e2e/fake/fakeGoogle.ts`, sostituito solo nei test da `e2e/vite.e2e.config.ts`; non entra mai nella build di produzione). Ogni test riproduce una situazione reale (connessione lenta, caricamento fallito, sessione scaduta, secondo dispositivo con copia vecchia, conflitto, nuova associazione, modifiche durante un salvataggio, ricevute: ristampa e annullamento, più schede, errori di salvataggio locale, backup giornaliero unico) e verifica che i dati su Drive restino corretti.

`e2e/sync-merge.spec.ts` (patch S-1) simula il secondo dispositivo scrivendo nel finto Drive (`window.__drive`): modifiche diverse fatte insieme, stesso dato cambiato dai due lati (vince il più recente, l'altro nei backup), socio eliminato altrove mentre qui lo si modificava, dati altrui che arrivano entro 15 secondi, unione all'accesso, unione che toglierebbe più di 10 soci (popup), ricevute con lo stesso numero.

GitHub Actions li esegue a ogni modifica (job `sync-e2e` in `.github/workflows/check.yml`).

- **Se un test fallisce, la modifica può far perdere dati: correggi la modifica, non il test.**
- **MAI eliminare, saltare (`test.skip`) o indebolire questi test.**
- Se cambi solo un'etichetta dell'interfaccia usata dai test ("Connetti Google", "Dati associazione", "Configurazione Guidata", la voce di menu "Soci" con il numero dei soci, "Usa Versione Google Drive", "Mantieni Versione Locale", "Riprova a caricare", "Disconnetti", "Riconnetti Google Drive Ora", "Personalizza il Gestionale") o gli id `#drive-loading-overlay` / `#conflict-overwrite-warning` / l'etichetta accessibile "Conferma sovrascrittura", aggiorna di conseguenza `e2e/helpers.ts` o `e2e/sync-drive.spec.ts`.
- Se cambi le firme delle funzioni Drive in `src/services/googleWorkspace.ts`, aggiorna anche `e2e/fake/fakeGoogle.ts`.

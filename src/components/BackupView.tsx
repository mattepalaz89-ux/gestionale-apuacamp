import React, { useState, useEffect } from 'react';
import { Download, Upload, FileSpreadsheet, HardDrive, ExternalLink, RefreshCw, FileText } from 'lucide-react';
import { AppState, exportBackupJSON, parseBackupJSON } from '../utils/storage';
import { exportTransactionsToCSV, exportMembersToCSV, exportAccountingToExcel } from '../utils/export';
import { todayIso } from '../utils/dates';
import { affiliationBodyName } from '../utils/affiliation';
import { AssociationProfile, Member, CashTransaction, GoogleFormFieldConfig } from '../types';
import {
  DriveFileItem,
  DRIVE_ROOT_FOLDER_NAME,
  listDriveFiles,
  uploadFileToDrive,
  createAndPopulateSpreadsheet,
  getSpreadsheetMetadata,
  readSpreadsheetSheet,
  createGoogleFormForActivity,
} from '../services/googleWorkspace';
import {
  downloadEmptyExcelTemplate,
  parseMembersFromRows,
  parseTransactionsFromRows,
} from '../utils/csvExcelImporter';
import { extractGoogleSpreadsheetId } from '../utils/sanitize';
import { GoogleFormBuilderModal } from './GoogleFormBuilderModal';

// Resta solo Impostazioni › Importa ed esporta: Drive e backup, Anno e archivio, Dati associazione e Azzera
// hanno le loro pagine in src/settings/ (pacchetti D-4 e D-5).
interface BackupViewProps {
  appState: AppState;
  googleUserEmail: string | null;
  onRestoreState: (state: AppState) => void;
  onUpdateProfile: (profile: AssociationProfile) => void;
  onImportMembers: (members: Member[], mode: 'append' | 'replace') => void;
  onImportTransactions: (txs: CashTransaction[], mode: 'append' | 'replace') => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  appState,
  googleUserEmail,
  onRestoreState,
  onUpdateProfile,
  onImportMembers,
  onImportTransactions,
}) => {
  const [isFormBuilderOpen, setIsFormBuilderOpen] = useState(false);

  // Google Workspace state
  const [isSyncing, setIsSyncing] = useState(false);
  const [workspaceStatus, setWorkspaceStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);
  const [driveSpreadsheets, setDriveSpreadsheets] = useState<DriveFileItem[]>([]);
  const [selectedSheetId, setSelectedSheetId] = useState<string>('');
  const [pastedSheetUrlOrId, setPastedSheetUrlOrId] = useState<string>('');
  const [importTargetType, setImportTargetType] = useState<'soci' | 'cassa'>('soci');

  const loadUserSpreadsheets = async () => {
    if (!googleUserEmail) return;
    try {
      const files = await listDriveFiles(
        "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false"
      );
      setDriveSpreadsheets(files);
      if (files.length > 0 && !selectedSheetId) {
        setSelectedSheetId(files[0].id);
      }
    } catch (err) {
      console.error('Error listing spreadsheets:', err);
    }
  };

  useEffect(() => {
    if (googleUserEmail) {
      loadUserSpreadsheets();
    } else {
      setDriveSpreadsheets([]);
    }
  }, [googleUserEmail]);

  const handleExportAllToGoogleSheets = async () => {
    if (!googleUserEmail) return;
    const confirmed = confirm(
      'Vuoi creare un nuovo foglio Google Sheets nella cartella "Gestionale ASD / 07_Backup_Sistema" contenente tutte le tabelle aggiornate (Soci, Flusso di Cassa, Iscritti Eventi e Ordini Gadget)?'
    );
    if (!confirmed) return;

    setIsSyncing(true);
    setWorkspaceStatus(null);
    try {
      const sociRows: (string | number | boolean)[][] = [
        [
          'Nome Bimbo/a',
          'Data Nascita',
          'Luogo Nascita',
          'Gruppo',
          'CF Bimbo',
          'Residenza',
          'Genitore',
          'CF Genitore',
          'Telefono',
          'Email',
          'Num Tessera',
          'Pagata',
          'Scadenza',
          'Assicurazione',
          'Consenso Foto',
          'Allergie',
          'Note / Condizioni',
          'Email Conferma Inviata',
        ],
        ...appState.members.map((m) => [
          m.childName,
          m.birthDate,
          m.birthPlace,
          m.group,
          m.childFiscalCode,
          m.childAddress,
          m.parentName,
          m.parentFiscalCode,
          m.parentPhone,
          m.parentEmail,
          m.membershipCardNumber,
          m.isPaid ? 'SI' : 'NO',
          m.expiryDate,
          m.insuranceType,
          m.photoConsent ? 'SI' : 'NO',
          m.allergies,
          m.notesConditions,
          m.confirmationEmailSent !== false ? 'SI' : 'NO',
        ]),
      ];

      const cassaRows: (string | number | boolean)[][] = [
        ['Data', 'Categoria', 'Entrata (€)', 'Uscita (€)', 'Canale', 'Dettagli / Causale'],
        ...appState.transactions.map((t) => [
          t.date,
          t.category,
          t.income ?? '',
          t.expense ?? '',
          t.method,
          t.description,
        ]),
      ];

      const eventiRows: (string | number | boolean)[][] = [
        [
          'Evento',
          'Bimbo/a',
          'Genitore',
          'Email',
          'Confermato',
          'Caparra (€)',
          'Caparra Pagata',
          'Saldo (€)',
          'Saldo Pagato',
          'Canale',
          'Email Inviata',
        ],
        ...appState.bookings.map((b) => [
          b.eventName,
          b.childName,
          b.parentName,
          b.parentEmail || '',
          b.confirmed ? 'SI' : 'NO',
          b.depositAmount,
          b.isDepositPaid ? 'SI' : 'NO',
          b.balanceAmount,
          b.isBalancePaid ? 'SI' : 'NO',
          b.paymentMethod,
          b.confirmationEmailSent ? 'SI' : 'NO',
        ]),
      ];

      const gadgetRows: (string | number | boolean)[][] = [
        [
          'Data',
          'Bimbo/a',
          'Genitore',
          'Articolo',
          'Taglia / Variante',
          'Quantità',
          'Totale (€)',
          'Pagato',
          'Consegnato',
          'Email Inviata',
        ],
        ...appState.gadgetOrders.map((g) => [
          g.date,
          g.childName,
          g.parentName,
          g.gadgetName,
          g.variant,
          g.quantity,
          g.totalPrice,
          g.isPaid ? 'SI' : 'NO',
          g.isDelivered ? 'SI' : 'NO',
          g.confirmationEmailSent ? 'SI' : 'NO',
        ]),
      ];

      const safeSlug =
        (appState.profile.name || 'ASD')
          .trim()
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'ASD';
      const res = await createAndPopulateSpreadsheet(
        `Gestionale_${safeSlug}_${appState.profile.activeYear}_${new Date()
          .toISOString()
          .slice(0, 10)}`,
        [
          { sheetTitle: 'Anagrafica_Soci', rows: sociRows },
          { sheetTitle: 'Flusso_Cassa', rows: cassaRows },
          { sheetTitle: 'Iscritti_Eventi', rows: eventiRows },
          { sheetTitle: 'Ordini_Gadget', rows: gadgetRows },
        ],
        'backup_sistema'
      );

      await loadUserSpreadsheets();
      setWorkspaceStatus({
        type: 'ok',
        text: 'Foglio Google Sheets creato nella cartella "Gestionale ASD / 07_Backup_Sistema"!',
        linkUrl: res.spreadsheetUrl,
        linkLabel: 'Apri Foglio Google Sheets',
      });
    } catch (err: any) {
      setWorkspaceStatus({
        type: 'err',
        text: err?.message || 'Errore durante l\'esportazione su Google Sheets.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportFromGoogleSheet = async () => {
    const effectiveSheetId = extractGoogleSpreadsheetId(pastedSheetUrlOrId) || selectedSheetId;
    if (!effectiveSheetId) return;
    setIsSyncing(true);
    setWorkspaceStatus(null);
    try {
      const meta = await getSpreadsheetMetadata(effectiveSheetId);
      let targetTab = meta.sheets[0] || 'Sheet1';
      if (importTargetType === 'cassa' && meta.sheets.length > 1) {
        const cashTab = meta.sheets.find((s) => {
          const l = s.toLowerCase();
          return (
            !l.includes('riepilogo') &&
            (l.includes('libro_cassa') ||
              l.includes('libro cassa') ||
              l.includes('flusso') ||
              l.includes('cassa') ||
              l.includes('movimenti'))
          );
        });
        if (cashTab) targetTab = cashTab;
      } else if (importTargetType === 'soci' && meta.sheets.length > 1) {
        const sociTab = meta.sheets.find((s) => {
          const l = s.toLowerCase();
          return l.includes('soci') || l.includes('anagrafica') || l.includes('tesser');
        });
        if (sociTab) targetTab = sociTab;
      }

      const rows = await readSpreadsheetSheet(effectiveSheetId, targetTab);

      if (importTargetType === 'soci') {
        const parsed = parseMembersFromRows(rows);
        onImportMembers(parsed, 'append');
        setWorkspaceStatus({
          type: 'ok',
          text: `Importati ${parsed.length} soci dal foglio Google "${meta.title}" (${targetTab})!`,
          linkUrl: meta.spreadsheetUrl,
          linkLabel: 'Vedi Foglio Sorgente',
        });
      } else {
        const parsed = parseTransactionsFromRows(rows, appState.profile.activeYear);
        onImportTransactions(parsed, 'append');
        setWorkspaceStatus({
          type: 'ok',
          text: `Importati ${parsed.length} movimenti di cassa dal foglio Google "${meta.title}" (${targetTab})!`,
          linkUrl: meta.spreadsheetUrl,
          linkLabel: 'Vedi Foglio Sorgente',
        });
      }
    } catch (err: any) {
      setWorkspaceStatus({
        type: 'err',
        text: err?.message || 'Errore nell\'importazione da Google Sheets.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveBackupToGoogleDrive = async () => {
    if (!googleUserEmail) return;
    const confirmed = confirm(
      'Confermi il salvataggio del file di backup JSON completo nella cartella Google Drive "Gestionale ASD / 07_Backup_Sistema"?'
    );
    if (!confirmed) return;

    setIsSyncing(true);
    setWorkspaceStatus(null);
    try {
      const jsonStr = exportBackupJSON(appState);
      const safeSlug =
        (appState.profile.name || 'ASD')
          .trim()
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'ASD';
      const fileName = `Backup_${safeSlug}_${appState.profile.activeYear}_${todayIso()}.json`;
      const uploaded = await uploadFileToDrive({
        name: fileName,
        content: jsonStr,
        mimeType: 'application/json',
        category: 'backup_sistema',
      });
      setWorkspaceStatus({
        type: 'ok',
        text: `Backup "${uploaded.name}" salvato in "Gestionale ASD / 07_Backup_Sistema"!`,
        linkUrl: uploaded.webViewLink,
        linkLabel: 'Apri su Google Drive',
      });
    } catch (err: any) {
      setWorkspaceStatus({
        type: 'err',
        text: err?.message || 'Errore nel salvataggio del backup su Google Drive.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateMembershipGoogleForm = async (customParams?: {
    title: string;
    description: string;
    fields: GoogleFormFieldConfig[];
  }) => {
    if (!googleUserEmail) return;
    const ok = confirm(
      `Vuoi creare automaticamente il Modulo Google personalizzato nella cartella "Gestionale ASD / 01_Anagrafica_Soci_e_Tessere" per il Tesseramento Soci ${appState.profile.activeYear}?`
    );
    if (!ok) return;

    setIsSyncing(true);
    setWorkspaceStatus(null);
    try {
      const form = await createGoogleFormForActivity({
        title:
          customParams?.title ||
          `Modulo Tesseramento Annuale ${appState.profile.activeYear} - ${appState.profile.name}`,
        description:
          customParams?.description ||
          `Richiesta di iscrizione e tesseramento${affiliationBodyName(appState.profile) ? ` ${affiliationBodyName(appState.profile)}` : ''} ${appState.profile.activeYear} per le attività di ${appState.profile.name}.`,
        formType: 'tesseramento',
        customFields: customParams?.fields,
      });
      setIsFormBuilderOpen(false);
      setWorkspaceStatus({
        type: 'ok',
        text: `Modulo Google personalizzato per il Tesseramento ${appState.profile.activeYear} creato e salvato in "Gestionale ASD / 01_Anagrafica_Soci_e_Tessere"!`,
        linkUrl: form.responderUri,
        linkLabel: 'Apri Modulo Google Tesseramento',
      });
    } catch (err: any) {
      setWorkspaceStatus({
        type: 'err',
        text: err?.message || 'Errore nella creazione del Google Form.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const parsed = parseBackupJSON(content);
      if (parsed) {
        if (
          confirm(
            'Confermi il ripristino del backup? I dati correnti verranno sostituiti con quelli del file.'
          )
        ) {
          onRestoreState(parsed);
        }
      }
    };
    reader.readAsText(file);
  };

  // Messaggio delle azioni (fogli e moduli Google, importazioni), in cima alla pagina.
  const statusBanner = workspaceStatus && (
    <div
      className={`p-4 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
        workspaceStatus.type === 'ok'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
          : 'bg-rose-50 border-rose-200 text-rose-900'
      }`}
    >
      <span className="font-medium">{workspaceStatus.text}</span>
      <div className="flex items-center gap-3">
        {workspaceStatus.linkUrl && (
          <a
            href={workspaceStatus.linkUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-bold underline"
          >
            <span>{workspaceStatus.linkLabel || 'Apri in Google Drive'}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        <button
          onClick={() => setWorkspaceStatus(null)}
          className="font-bold text-slate-500 hover:text-slate-800"
        >
          ✕
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-5xl">
      {statusBanner}
      {/* SECTION 2: AZIONI RAPIDE GOOGLE SHEETS & MODULI GOOGLE */}
      {googleUserEmail && (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4">
          <h3 className="font-bold text-slate-900 text-base">
            Strumenti Google Sheets & Moduli Google (Sincronizzati con "{DRIVE_ROOT_FOLDER_NAME}")
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  Esporta Riepilogo Globale su Sheets
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Crea un foglio Google in "07_Backup_Sistema" con 4 schede: Soci, Cassa, Iscritti
                  Eventi e Ordini Gadget.
                </p>
              </div>
              <button
                onClick={handleExportAllToGoogleSheets}
                disabled={isSyncing}
                className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Crea Foglio Google Sheets</span>
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-blue-600" />
                  Salva Backup JSON su Drive
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Salva l'intero database nella sottocartella "Gestionale ASD / 07_Backup_Sistema".
                </p>
              </div>
              <button
                onClick={handleSaveBackupToGoogleDrive}
                disabled={isSyncing}
                className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>Salva su Google Drive</span>
              </button>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-purple-600" />
                  Genera Modulo Google Soci
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Crea un Google Form in "01_Anagrafica_Soci_e_Tessere" per raccogliere i
                  tesseramenti.
                </p>
              </div>
              <button
                onClick={() => setIsFormBuilderOpen(true)}
                disabled={isSyncing}
                className="w-full py-2 px-3 bg-purple-700 hover:bg-purple-800 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Personalizza & Crea Form Soci</span>
              </button>
            </div>

            <div className="md:col-span-3 p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900">
                  Importa Dati da un Foglio Google Sheets nel tuo Drive
                </div>
                <p className="text-[11px] text-slate-500">
                  Seleziona un foglio creato dal gestionale (permesso <code className="font-mono">drive.file</code>) oppure incolla il link o l&apos;ID di qualsiasi Foglio Google del tuo account.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={importTargetType}
                  onChange={(e) => setImportTargetType(e.target.value as 'soci' | 'cassa')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-medium"
                >
                  <option value="soci">Importa come: Soci</option>
                  <option value="cassa">Importa come: Movimenti Cassa</option>
                </select>
                <select
                  value={selectedSheetId}
                  onChange={(e) => setSelectedSheetId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white max-w-xs"
                >
                  {driveSpreadsheets.length === 0 ? (
                    <option value="">Fogli creati dall&apos;app (nessuno)</option>
                  ) : (
                    driveSpreadsheets.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  value={pastedSheetUrlOrId}
                  onChange={(e) => setPastedSheetUrlOrId(e.target.value)}
                  placeholder="Oppure incolla link / ID Foglio Google..."
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white min-w-[220px]"
                />
                <button
                  onClick={handleImportFromGoogleSheet}
                  disabled={
                    (!selectedSheetId && !extractGoogleSpreadsheetId(pastedSheetUrlOrId)) ||
                    isSyncing
                  }
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold rounded-lg transition-colors"
                >
                  Importa da Foglio
                </button>
                <button
                  onClick={loadUserSpreadsheets}
                  className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 bg-white rounded-lg"
                  title="Ricarica lista fogli da Drive"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: DOWNLOADABLE EMPTY EXCEL TEMPLATES (.XLSX) */}
      {(
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base">
            Modelli Excel Vuoti Scaricabili (.xlsx) — Pronti da Compilare e Ricaricare
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Scarica i modelli vuoti con le intestazioni ufficiali per compilarli offline in Excel e
            ricaricarli nelle rispettive sezioni del gestionale.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              type: 'soci' as const,
              title: 'Modello Anagrafica Soci',
              desc: '18 colonne (Bimbo, Genitore, CF, Tessera, Assicurazione, Allergie, Foto)',
            },
            {
              type: 'cassa' as const,
              title: 'Modello Libro Cassa',
              desc: 'Data, Categoria, Entrata, Uscita, Canale di Pagamento e Causale',
            },
            {
              type: 'eventi' as const,
              title: 'Modello Iscritti Evento',
              desc: 'Partecipante, Genitore, Caparra, Saldo, Stato e Note evento',
            },
            {
              type: 'gadget' as const,
              title: 'Modello Ordini Gadget',
              desc: 'Prenotazione magliette, tazze, cappellini, taglie e stato pagamento',
            },
          ].map((tpl) => (
            <div
              key={tpl.type}
              className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="font-bold text-slate-900 text-xs">{tpl.title}</div>
                <p className="text-[11px] text-slate-500 mt-1">{tpl.desc}</p>
              </div>
              <button
                onClick={() => downloadEmptyExcelTemplate(tpl.type, appState.profile.name, appState.profile.activeYear)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Scarica .xlsx</span>
              </button>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* SECTION 4: LOCAL BACKUP & EXPORT */}
      {(
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-2xs space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base">
            Backup Locale sul Computer (.JSON / .XLSX / .CSV)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Salva o ripristina una copia locale dell'intero gestionale sul tuo computer.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {(
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-xs">
              <Upload className="w-4 h-4 text-blue-600" />
              Ripristina da File Backup (.JSON)
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Carica un file .JSON salvato in precedenza per ripristinare tutti gli archivi.
            </p>
            <label className="mt-2 w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Seleziona File JSON...</span>
              <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
          )}
        </div>

        {(
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 font-medium">
            Esportazione rapida contabilità in Excel (.xlsx) e tabelle CSV:
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() =>
                exportAccountingToExcel({
                  transactions: appState.transactions,
                  initialFund: appState.initialFund,
                  initialFundBank: appState.initialFundBank,
                  initialFundCash: appState.initialFundCash,
                  initialFundPaypal: appState.profile.initialFundPaypal || 0,
                  paymentAccounts: appState.profile.paymentAccounts,
                  paypalExpenseSourceAccount: appState.profile.paypalExpenseSourceAccount,
                  customPaymentAccounts: appState.profile.customPaymentAccounts,
                  fiscalYear: appState.profile.activeYear,
                  associationName: appState.profile.name,
                })
              }
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Esporta Contabilità (.XLSX)</span>
            </button>
            <button
              onClick={() =>
                exportTransactionsToCSV(appState.transactions, appState.profile.name)
              }
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Flusso Cassa (.CSV)</span>
            </button>
            <button
              onClick={() => exportMembersToCSV(appState.members, appState.profile.name)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Anagrafica Soci (.CSV)</span>
            </button>
          </div>
        </div>
        )}
      </div>
      )}

      {/* SECTION 5: ASSOCIATION PROFILE SETTINGS (MULTI-ASD READY) */}
      {/* Custom Google Form Field Builder Modal */}
      <GoogleFormBuilderModal
        isOpen={isFormBuilderOpen}
        onClose={() => setIsFormBuilderOpen(false)}
        initialFormType="tesseramento"
        initialTitle={`Modulo Tesseramento Annuale ${appState.profile.activeYear} - ${appState.profile.name}`}
        initialDescription={`Richiesta di iscrizione e tesseramento ${appState.profile.activeYear} per le attività di ${appState.profile.name}.`}
        profile={appState.profile}
        googleUserEmail={googleUserEmail}
        onSaveStandardFieldsToProfile={(updatedFields) => {
          const updated = { ...appState.profile, formStandardFields: updatedFields };
          onUpdateProfile(updated);
        }}
        onConfirmGenerateForm={async (params) => {
          await handleCreateMembershipGoogleForm(params);
        }}
        isGenerating={isSyncing}
      />
    </div>
  );
};

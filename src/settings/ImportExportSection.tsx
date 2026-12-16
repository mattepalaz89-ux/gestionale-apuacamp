// Impostazioni › Importa ed esporta (pacchetto D-6, IMP-07, IMP-10…IMP-13, IMP-15, RCF-03): esportazioni,
// modelli Excel vuoti, ripristino da un file .json, fogli e Moduli Google. Prende il posto di BackupView.
// Niente più finestre «Sei sicuro?»: creare un foglio, una copia o un modulo non cancella niente; il ripristino
// e l'importazione da foglio sono subito, con «Annulla» (lo mostra App).
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type JSX } from 'react';
import { Download, FileSpreadsheet, FileText, HardDrive, RefreshCw, Upload } from 'lucide-react';
import type { AssociationProfile, CashTransaction, GoogleFormFieldConfig, Member } from '../types';
import { type AppState, exportBackupJSON, parseBackupJSON } from '../utils/storage';
import {
  exportAccountingToExcel,
  exportMembersToCSV,
  exportReceiptsRegistryToExcel,
  exportTransactionsToCSV,
} from '../utils/export';
import { downloadEmptyExcelTemplate, parseMembersFromRows, parseTransactionsFromRows } from '../utils/csvExcelImporter';
import { affiliationBodyName } from '../utils/affiliation';
import { todayIso } from '../utils/dates';
import {
  type DriveFileItem,
  createAndPopulateSpreadsheet,
  createGoogleFormForActivity,
  getSpreadsheetMetadata,
  listDriveFiles,
  readSpreadsheetSheet,
  uploadFileToDrive,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { GoogleFormBuilderModal } from '../components/GoogleFormBuilderModal';
import { Button, IconButton } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { useToast } from '../ui/Toast';
import { useFocusFirstError } from '../events/formParts';
import { t, type MessageKey } from '../i18n';
import { backupFileName } from './drivePage';
import {
  EXCEL_TEMPLATES,
  buildSpreadsheetTabs,
  pickImportTab,
  resolveSheetId,
  spreadsheetTitle,
  type ImportTarget,
} from './importExportPage';

const CARD_CLASS = 'flex flex-col gap-4 rounded-card border border-border bg-surface p-4';
const TILE_CLASS = 'flex flex-col justify-between gap-3 rounded-card border border-border bg-surface-muted p-4';

const SHEETS_QUERY = "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
const openInNewTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
const messageOf = (err: unknown): string => (err instanceof Error && err.message ? err.message : String(err));

export interface SheetSource {
  title: string;
  tab: string;
  url: string;
}

export interface ImportExportSectionProps {
  state: AppState;
  googleUserEmail: string | null;
  onGoogleSignIn(): void;
  /** Applica la modifica al profilo più recente (due persone sullo stesso account). */
  onChangeProfile(label: string, update: (profile: AssociationProfile) => AssociationProfile): void;
  /** Sostituisce i dati con quelli del file (dopo la copia di sicurezza) e mostra «Annulla». */
  onRestoreFromFile(restored: AppState, fileName: string): void;
  /** Aggiunge le righe lette dal foglio e mostra «Annulla», che toglie solo quelle. */
  onImportFromSheet(target: ImportTarget, items: Member[] | CashTransaction[], source: SheetSource): void;
}

type Busy = 'sheet' | 'backup' | 'form' | 'import' | null;

export function ImportExportSection(props: ImportExportSectionProps): JSX.Element {
  const { state, googleUserEmail } = props;
  const { profile } = state;
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [formBuilderOpen, setFormBuilderOpen] = useState(false);
  const [sheets, setSheets] = useState<DriveFileItem[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [pasted, setPasted] = useState('');
  const [target, setTarget] = useState<ImportTarget>('soci');
  const [sheetError, setSheetError] = useState<MessageKey | null>(null);
  const importRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(importRef, attempt);

  const googleError = (err: unknown) =>
    toast.show({ message: t('settings.importExport.google.error', { message: messageOf(err) }), tone: 'danger' });

  const loadSheets = async () => {
    if (!googleUserEmail) return;
    try {
      const files = await listDriveFiles(SHEETS_QUERY);
      setSheets(files);
      setSelectedSheet((cur) => (cur && files.some((f) => f.id === cur) ? cur : (files[0]?.id ?? '')));
    } catch (err) {
      googleError(err);
    }
  };

  useEffect(() => {
    if (googleUserEmail) void loadSheets();
    else setSheets([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleUserEmail]);

  const pickFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseBackupJSON(String(reader.result ?? ''));
      if (!parsed) {
        toast.show({ message: t('settings.importExport.restore.invalid', { name: file.name }), tone: 'danger' });
        return;
      }
      props.onRestoreFromFile(parsed, file.name);
    };
    reader.readAsText(file);
  };

  const createSheet = async () => {
    setBusy('sheet');
    try {
      const res = await createAndPopulateSpreadsheet(
        spreadsheetTitle(profile.name, profile.activeYear, todayIso()),
        buildSpreadsheetTabs(state),
        'backup_sistema',
      );
      await loadSheets();
      toast.show({
        message: t('settings.importExport.google.sheetCreated'),
        tone: 'success',
        action: {
          label: t('settings.importExport.google.openSheet'),
          onSelect: () => openInNewTab(res.spreadsheetUrl),
        },
      });
    } catch (err) {
      googleError(err);
    } finally {
      setBusy(null);
    }
  };

  const saveBackup = async () => {
    setBusy('backup');
    try {
      const uploaded = await uploadFileToDrive({
        name: backupFileName(profile.name, profile.activeYear, todayIso()),
        content: exportBackupJSON(state),
        mimeType: 'application/json',
        category: 'backup_sistema',
      });
      toast.show({
        message: t('settings.importExport.google.backupSaved', { name: uploaded.name }),
        tone: 'success',
        action: uploaded.webViewLink
          ? { label: t('settings.importExport.google.openDrive'), onSelect: () => openInNewTab(uploaded.webViewLink!) }
          : undefined,
      });
    } catch (err) {
      googleError(err);
    } finally {
      setBusy(null);
    }
  };

  const formTitle = `Modulo Tesseramento Annuale ${profile.activeYear} - ${profile.name}`;
  const body = affiliationBodyName(profile);
  const formDescription = `Richiesta di iscrizione e tesseramento${body ? ` ${body}` : ''} ${profile.activeYear} per le attività di ${profile.name}.`;

  const createForm = async (params: { title: string; description: string; fields: GoogleFormFieldConfig[] }) => {
    setBusy('form');
    try {
      const form = await createGoogleFormForActivity({
        title: params.title || formTitle,
        description: params.description || formDescription,
        formType: 'tesseramento',
        customFields: params.fields,
      });
      setFormBuilderOpen(false);
      toast.show({
        message: t('settings.importExport.google.formCreated', { year: profile.activeYear }),
        tone: 'success',
        action: { label: t('settings.importExport.google.openForm'), onSelect: () => openInNewTab(form.responderUri) },
      });
    } catch (err) {
      googleError(err);
    } finally {
      setBusy(null);
    }
  };

  const runImport = async (e: FormEvent) => {
    e.preventDefault();
    const resolved = resolveSheetId(pasted, selectedSheet);
    if ('error' in resolved) {
      setSheetError(resolved.error);
      setAttempt((n) => n + 1);
      return;
    }
    setSheetError(null);
    setBusy('import');
    try {
      const meta = await getSpreadsheetMetadata(resolved.id);
      const tab = pickImportTab(meta.sheets, target);
      const rows = await readSpreadsheetSheet(resolved.id, tab);
      const items =
        target === 'soci' ? parseMembersFromRows(rows) : parseTransactionsFromRows(rows, profile.activeYear);
      if (items.length === 0) {
        toast.show({ message: t('settings.importExport.sheet.empty', { tab, title: meta.title }), tone: 'info' });
        return;
      }
      props.onImportFromSheet(target, items, { title: meta.title, tab, url: meta.spreadsheetUrl });
      setPasted('');
    } catch (err) {
      googleError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-base text-muted-foreground">{t('settings.importExport.intro')}</p>

      <section className={CARD_CLASS} aria-labelledby="io-export-title" data-testid="io-export">
        <div className="flex flex-col gap-1">
          <h2 id="io-export-title" className="text-lg font-semibold">
            {t('settings.importExport.export.title')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('settings.importExport.export.hint', { year: profile.activeYear })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            id="btn-export-accounting"
            icon={FileSpreadsheet}
            onClick={() =>
              void exportAccountingToExcel({
                transactions: state.transactions,
                initialFund: state.initialFund,
                initialFundBank: state.initialFundBank,
                initialFundCash: state.initialFundCash,
                initialFundPaypal: profile.initialFundPaypal || 0,
                paymentAccounts: profile.paymentAccounts,
                paypalExpenseSourceAccount: profile.paypalExpenseSourceAccount,
                customPaymentAccounts: profile.customPaymentAccounts,
                fiscalYear: profile.activeYear,
                associationName: profile.name,
              })
            }
          >
            {t('settings.importExport.export.accounting')}
          </Button>
          <Button
            id="btn-export-cash-csv"
            variant="secondary"
            icon={Download}
            onClick={() => exportTransactionsToCSV(state.transactions, profile.name)}
          >
            {t('settings.importExport.export.cash')}
          </Button>
          <Button
            id="btn-export-members-csv"
            variant="secondary"
            icon={Download}
            onClick={() => exportMembersToCSV(state.members, profile.name)}
          >
            {t('settings.importExport.export.members')}
          </Button>
          <Button
            id="btn-export-receipts"
            variant="secondary"
            icon={Download}
            onClick={() =>
              void exportReceiptsRegistryToExcel({
                receipts: state.receipts || [],
                associationName: profile.name,
                filterYear: profile.activeYear,
              })
            }
          >
            {t('settings.importExport.export.receipts')}
          </Button>
        </div>
      </section>

      <section className={CARD_CLASS} aria-labelledby="io-templates-title" data-testid="io-templates">
        <div className="flex flex-col gap-1">
          <h2 id="io-templates-title" className="text-lg font-semibold">
            {t('settings.importExport.templates.title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('settings.importExport.templates.hint')}</p>
        </div>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {EXCEL_TEMPLATES.map((tpl) => (
            <li key={tpl.type} className={TILE_CLASS}>
              <div className="flex flex-col gap-1">
                <h3 id={`template-${tpl.type}-title`} className="text-base font-semibold">
                  {t(tpl.titleKey)}
                </h3>
                <p className="text-sm text-muted-foreground">{t(tpl.descKey)}</p>
              </div>
              <div>
                <Button
                  id={`btn-template-${tpl.type}`}
                  variant="secondary"
                  icon={Download}
                  aria-describedby={`template-${tpl.type}-title`}
                  onClick={() => void downloadEmptyExcelTemplate(tpl.type, profile.name, profile.activeYear)}
                >
                  {t('settings.importExport.templates.download')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={CARD_CLASS} aria-labelledby="io-restore-title" data-testid="io-restore">
        <div className="flex flex-col gap-1">
          <h2 id="io-restore-title" className="text-lg font-semibold">
            {t('settings.importExport.restore.title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('settings.importExport.restore.hint')}</p>
        </div>
        <div>
          <Button id="btn-restore-json" variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()}>
            {t('settings.importExport.restore.choose')}
          </Button>
          <input
            id="input-restore-json"
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            aria-hidden="true"
            tabIndex={-1}
            onChange={pickFile}
          />
        </div>
      </section>

      <section className={CARD_CLASS} aria-labelledby="io-google-title" data-testid="io-google">
        <h2 id="io-google-title" className="text-lg font-semibold">
          {t('settings.importExport.google.title')}
        </h2>
        {!googleUserEmail ? (
          <>
            <p className="text-sm text-muted-foreground">{t('settings.importExport.google.notConnected')}</p>
            <div>
              <GoogleSignInButton onClick={props.onGoogleSignIn} label={t('settings.importExport.google.connect')} />
            </div>
          </>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <li className={TILE_CLASS}>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold">{t('settings.importExport.google.sheetTitle')}</h3>
                  <p className="text-sm text-muted-foreground">{t('settings.importExport.google.sheetHint')}</p>
                </div>
                <div>
                  <Button
                    id="btn-google-create-sheet"
                    variant="secondary"
                    icon={FileSpreadsheet}
                    loading={busy === 'sheet'}
                    disabled={busy !== null}
                    onClick={() => void createSheet()}
                  >
                    {t('settings.importExport.google.createSheet')}
                  </Button>
                </div>
              </li>
              <li className={TILE_CLASS}>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold">{t('settings.importExport.google.backupTitle')}</h3>
                  <p className="text-sm text-muted-foreground">{t('settings.importExport.google.backupHint')}</p>
                </div>
                <div>
                  <Button
                    id="btn-google-save-backup"
                    variant="secondary"
                    icon={HardDrive}
                    loading={busy === 'backup'}
                    disabled={busy !== null}
                    onClick={() => void saveBackup()}
                  >
                    {t('settings.importExport.google.saveBackup')}
                  </Button>
                </div>
              </li>
              <li className={TILE_CLASS}>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold">{t('settings.importExport.google.formTitle')}</h3>
                  <p className="text-sm text-muted-foreground">{t('settings.importExport.google.formHint')}</p>
                </div>
                <div>
                  <Button
                    id="btn-google-prepare-form"
                    variant="secondary"
                    icon={FileText}
                    disabled={busy !== null}
                    onClick={() => setFormBuilderOpen(true)}
                  >
                    {t('settings.importExport.google.prepareForm')}
                  </Button>
                </div>
              </li>
            </ul>

            <form
              ref={importRef}
              onSubmit={(e) => void runImport(e)}
              noValidate
              className="flex flex-col gap-4 border-t border-border pt-4"
              aria-labelledby="io-sheet-title"
              data-testid="io-sheet-import"
            >
              <div className="flex flex-col gap-1">
                <h3 id="io-sheet-title" className="text-base font-semibold">
                  {t('settings.importExport.sheet.title')}
                </h3>
                <p className="text-sm text-muted-foreground">{t('settings.importExport.sheet.hint')}</p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field id="select-sheet-target" label={t('settings.importExport.sheet.target')}>
                  {(c) => (
                    <select
                      {...c}
                      className={CONTROL_CLASS}
                      value={target}
                      onChange={(e) => setTarget(e.target.value as ImportTarget)}
                    >
                      <option value="soci">{t('settings.importExport.sheet.targetSoci')}</option>
                      <option value="cassa">{t('settings.importExport.sheet.targetCassa')}</option>
                    </select>
                  )}
                </Field>
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field id="select-sheet-file" label={t('settings.importExport.sheet.pick')}>
                      {(c) => (
                        <select
                          {...c}
                          className={CONTROL_CLASS}
                          value={selectedSheet}
                          disabled={sheets.length === 0}
                          onChange={(e) => setSelectedSheet(e.target.value)}
                        >
                          {sheets.length === 0 ? (
                            <option value="">{t('settings.importExport.sheet.none')}</option>
                          ) : (
                            sheets.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))
                          )}
                        </select>
                      )}
                    </Field>
                  </div>
                  <IconButton
                    id="btn-sheet-refresh"
                    icon={RefreshCw}
                    label={t('settings.importExport.sheet.refresh')}
                    variant="secondary"
                    onClick={() => void loadSheets()}
                  />
                </div>
                <div className="md:col-span-2">
                  <Field
                    id="input-sheet-link"
                    label={t('settings.importExport.sheet.paste')}
                    hint={t('settings.importExport.sheet.pasteHint')}
                    error={sheetError ? t(sheetError) : undefined}
                  >
                    {(c) => (
                      <input
                        {...c}
                        type="url"
                        inputMode="url"
                        autoComplete="off"
                        className={CONTROL_CLASS}
                        value={pasted}
                        onChange={(e) => {
                          setPasted(e.target.value);
                          if (sheetError) setSheetError(null);
                        }}
                      />
                    )}
                  </Field>
                </div>
              </div>
              <div>
                <Button
                  id="btn-sheet-import"
                  type="submit"
                  icon={Upload}
                  loading={busy === 'import'}
                  disabled={busy !== null && busy !== 'import'}
                >
                  {t('settings.importExport.sheet.import')}
                </Button>
              </div>
            </form>
          </>
        )}
      </section>

      <GoogleFormBuilderModal
        isOpen={formBuilderOpen}
        onClose={() => setFormBuilderOpen(false)}
        initialFormType="tesseramento"
        initialTitle={formTitle}
        initialDescription={formDescription}
        profile={profile}
        googleUserEmail={googleUserEmail}
        onSaveStandardFieldsToProfile={(fields) =>
          props.onChangeProfile('Campi del modulo Google', (p) => ({ ...p, formStandardFields: fields }))
        }
        onConfirmGenerateForm={createForm}
        isGenerating={busy === 'form'}
      />
    </div>
  );
}

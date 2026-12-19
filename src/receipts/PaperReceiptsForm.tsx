// Pacchetto E-1: registrare le ricevute scritte su carta (a numeri o da un Excel) e completarne i dati dopo.
import { useRef, useState, type FormEvent, type JSX, type ReactNode } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { Icon } from '../ui/Icon';
import { t, tPlural, type MessageKey } from '../i18n';
import type { IssuedReceipt, PaymentMethod } from '../types';
import { useFocusFirstError } from '../events/formParts';
import { readAmount } from '../events/reportForms';
import { readUploadedSpreadsheetRows } from '../utils/csvExcelImporter';
import { formatReceiptNumber, nextReceiptProgressive } from '../utils/receipts';
import {
  downloadPaperReceiptsTemplate,
  paperEntriesFromRows,
  paperNumberConflicts,
  parseReceiptNumbers,
  PAYMENT_METHODS,
  type PaperReceiptEntry,
  type PaperRowsResult,
} from './paperReceipts';

const SELECTED = 'border-primary bg-primary-soft';

export interface PaperDetails {
  issueDate: string;
  payerName: string;
  payerFiscalCode: string;
  description: string;
  amount: string;
  paymentMethod: PaymentMethod;
}

type DetailErrors = Partial<Record<'issueDate' | 'amount', string>>;

/** Controlla data (nell'anno della ricevuta) e importo; con la Cassa servono tutti e due. */
function detailErrors(d: PaperDetails, year: number | null, addToCash: boolean): DetailErrors {
  const errors: DetailErrors = {};
  const amount = d.amount.trim() ? readAmount(d.amount) : 0;
  if (Number.isNaN(amount) || amount < 0) errors.amount = t('receipts.paper.amountError');
  if (d.issueDate && year !== null && Number(d.issueDate.slice(0, 4)) !== year) {
    errors.issueDate = t('receipts.paper.dateYearError', { year });
  }
  if (addToCash && !errors.amount && !errors.issueDate && (!(amount > 0) || !d.issueDate)) {
    if (!(amount > 0)) errors.amount = t('receipts.paper.cashNeedsData');
    if (!d.issueDate) errors.issueDate = t('receipts.paper.cashNeedsData');
  }
  return errors;
}

function DetailFields({
  value,
  onChange,
  errors,
  idPrefix,
}: {
  value: PaperDetails;
  onChange(next: PaperDetails): void;
  errors: DetailErrors;
  idPrefix: string;
}) {
  const set = <K extends keyof PaperDetails>(key: K, v: PaperDetails[K]) => onChange({ ...value, [key]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${idPrefix}-date`} label={t('receipts.paper.date')} error={errors.issueDate}>
        {(c) => (
          <input
            {...c}
            type="date"
            className={CONTROL_CLASS}
            value={value.issueDate}
            onChange={(e) => set('issueDate', e.target.value)}
          />
        )}
      </Field>
      <Field id={`${idPrefix}-amount`} label={t('receipts.paper.amount')} error={errors.amount}>
        {(c) => (
          <input
            {...c}
            type="text"
            inputMode="decimal"
            className={CONTROL_CLASS}
            value={value.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        )}
      </Field>
      <Field id={`${idPrefix}-payer`} label={t('receipts.paper.payer')}>
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={value.payerName}
            onChange={(e) => set('payerName', e.target.value)}
          />
        )}
      </Field>
      <Field id={`${idPrefix}-fiscal-code`} label={t('receipts.paper.fiscalCode')}>
        {(c) => (
          <input
            {...c}
            type="text"
            autoCapitalize="characters"
            className={CONTROL_CLASS}
            value={value.payerFiscalCode}
            onChange={(e) => set('payerFiscalCode', e.target.value)}
          />
        )}
      </Field>
      <Field id={`${idPrefix}-description`} label={t('receipts.paper.description')}>
        {(c) => (
          <input
            {...c}
            type="text"
            className={CONTROL_CLASS}
            value={value.description}
            onChange={(e) => set('description', e.target.value)}
          />
        )}
      </Field>
      <Field id={`${idPrefix}-method`} label={t('receipts.paper.method')}>
        {(c) => (
          <select
            {...c}
            className={CONTROL_CLASS}
            value={value.paymentMethod}
            onChange={(e) => set('paymentMethod', e.target.value as PaymentMethod)}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );
}

function CashCheckbox({ checked, onChange }: { checked: boolean; onChange(v: boolean): void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input
        id="input-paper-add-to-cash"
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="flex flex-col gap-1">
        <span className="font-medium">{t('receipts.paper.addToCash')}</span>
        <span className="text-sm text-muted-foreground">{t('receipts.paper.addToCashHint')}</span>
      </span>
    </label>
  );
}

function Actions({ submitId, submitLabel, onCancel }: { submitId: string; submitLabel: string; onCancel(): void }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" onClick={onCancel}>
        {t('common.actions.close')}
      </Button>
      <Button id={submitId} type="submit">
        {submitLabel}
      </Button>
    </div>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  );
}

export interface PaperReceiptsSubmit {
  entries: PaperReceiptEntry[];
  addToCash: boolean;
}

export function PaperReceiptsForm({
  receipts,
  activeYear,
  numberFormat,
  onSubmit,
  onCancel,
}: {
  receipts: IssuedReceipt[];
  activeYear: number;
  numberFormat?: string;
  onSubmit(value: PaperReceiptsSubmit): void;
  onCancel(): void;
}): JSX.Element {
  const [mode, setMode] = useState<'numbers' | 'excel'>('numbers');
  const [numbers, setNumbers] = useState('');
  const [yearText, setYearText] = useState(String(activeYear));
  const [details, setDetails] = useState<PaperDetails>({
    issueDate: '',
    payerName: '',
    payerFiscalCode: '',
    description: '',
    amount: '',
    paymentMethod: 'Contanti',
  });
  const [addToCash, setAddToCash] = useState(false);
  const [fileName, setFileName] = useState('');
  const [rowsResult, setRowsResult] = useState<PaperRowsResult | null>(null);
  const [fileError, setFileError] = useState(false);
  const [errors, setErrors] = useState<{
    numbers?: string;
    year?: string;
    details?: DetailErrors;
    excel?: string;
  }>({});
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);

  const yearNumber = /^\d{4}$/.test(yearText.trim()) ? Number(yearText.trim()) : null;
  const shownYear = yearNumber ?? activeYear;
  const next = formatReceiptNumber(nextReceiptProgressive(receipts, shownYear), shownYear, numberFormat);
  const fmt = (e: { progressive: number; year: number }) => formatReceiptNumber(e.progressive, e.year, numberFormat);

  const fail = (next: typeof errors) => {
    setErrors(next);
    setAttempt((n) => n + 1);
  };

  const submitNumbers = () => {
    const parsed = parseReceiptNumbers(numbers);
    const found: typeof errors = {};
    if (parsed.error) found.numbers = t(`receipts.paper.numbersErrors.${parsed.error}` as MessageKey);
    if (yearNumber === null) found.year = t('receipts.paper.yearError', { year: activeYear });
    const dErrors = detailErrors(details, yearNumber, addToCash);
    if (Object.keys(dErrors).length > 0) found.details = dErrors;
    if (!found.numbers && yearNumber !== null) {
      const conflicts = paperNumberConflicts(
        parsed.numbers.map((progressive) => ({ progressive, year: yearNumber })),
        receipts,
      );
      if (conflicts.length > 0) {
        found.numbers = tPlural('receipts.paper.used', conflicts.length, {
          numbers: conflicts.slice(0, 10).map(fmt).join(', ') + (conflicts.length > 10 ? '…' : ''),
        });
      }
    }
    if (Object.keys(found).length > 0 || yearNumber === null) return fail(found);
    const amount = details.amount.trim() ? readAmount(details.amount) : 0;
    onSubmit({
      addToCash,
      entries: parsed.numbers.map((progressive) => ({
        progressive,
        year: yearNumber,
        issueDate: details.issueDate,
        payerName: details.payerName.trim(),
        payerFiscalCode: details.payerFiscalCode.trim().toUpperCase(),
        description: details.description.trim(),
        amount,
        paymentMethod: details.paymentMethod,
      })),
    });
  };

  const submitExcel = () => {
    const entries = rowsResult?.entries.map((r) => r.entry) ?? [];
    if (entries.length === 0) return fail({ excel: t('receipts.paper.noneReady') });
    onSubmit({ entries, addToCash });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'numbers') submitNumbers();
    else submitExcel();
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setErrors({});
    try {
      const rows = await readUploadedSpreadsheetRows(file);
      setRowsResult(paperEntriesFromRows(rows, { defaultYear: activeYear, receipts }));
      setFileError(false);
    } catch {
      setRowsResult(null);
      setFileError(true);
    }
  };

  const ready = rowsResult?.entries.length ?? 0;
  const problems = rowsResult?.errors ?? [];

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="paper-receipts-form">
      <p className="text-sm text-muted-foreground">{t('receipts.paper.intro')}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('receipts.paper.mode')}</legend>
        <div className="flex flex-wrap gap-2">
          {(['numbers', 'excel'] as const).map((m) => (
            <label
              key={m}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 ${mode === m ? SELECTED : 'border-border'}`}
            >
              <input
                type="radio"
                name="paper-mode"
                className="size-5 shrink-0 accent-primary"
                checked={mode === m}
                onChange={() => {
                  setMode(m);
                  setErrors({});
                }}
              />
              {t(`receipts.paper.modes.${m}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {mode === 'numbers' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Field
                id="input-paper-numbers"
                label={t('receipts.paper.numbers')}
                hint={t('receipts.paper.numbersHint', { year: shownYear, next })}
                error={errors.numbers}
                required
              >
                {(c) => (
                  <input
                    {...c}
                    type="text"
                    inputMode="numeric"
                    className={CONTROL_CLASS}
                    value={numbers}
                    onChange={(e) => setNumbers(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <Field id="input-paper-year" label={t('receipts.paper.year')} error={errors.year} required>
              {(c) => (
                <input
                  {...c}
                  type="text"
                  inputMode="numeric"
                  className={CONTROL_CLASS}
                  value={yearText}
                  onChange={(e) => setYearText(e.target.value)}
                />
              )}
            </Field>
          </div>
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-2 text-sm font-medium">{t('receipts.paper.optional')}</legend>
            <DetailFields value={details} onChange={setDetails} errors={errors.details ?? {}} idPrefix="input-paper" />
          </fieldset>
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t('receipts.paper.excelIntro')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              id="btn-paper-template"
              variant="secondary"
              icon={Download}
              onClick={() => void downloadPaperReceiptsTemplate()}
            >
              {t('receipts.paper.template')}
            </Button>
            <Button
              id="btn-paper-choose-file"
              variant="secondary"
              icon={FileSpreadsheet}
              onClick={() => fileRef.current?.click()}
            >
              {t('receipts.paper.chooseFile')}
            </Button>
            <input
              ref={fileRef}
              id="input-paper-excel"
              type="file"
              accept=".xlsx,.xls,.csv"
              aria-label={t('receipts.paper.fileLabel')}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void readFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          {fileName && <p className="text-sm">{t('receipts.paper.fileChosen', { name: fileName })}</p>}
          {fileError && <ErrorText>{t('receipts.paper.fileError')}</ErrorText>}
          {rowsResult?.noHeader && <ErrorText>{t('receipts.paper.noHeader')}</ErrorText>}
          {rowsResult && !rowsResult.noHeader && (
            <div className="flex flex-col gap-2 rounded-control bg-surface-muted p-3" data-testid="paper-excel-summary">
              <p className="font-medium" role="status">
                <Icon icon={FileSpreadsheet} className="mr-2 inline" />
                {tPlural('receipts.paper.ready', ready)}
              </p>
              {problems.length > 0 && (
                <>
                  <p className="text-sm text-danger">{tPlural('receipts.paper.withProblems', problems.length)}</p>
                  <ul className="flex flex-col gap-1 text-sm">
                    {problems.slice(0, 20).map((p) => (
                      <li key={p.row}>
                        {t('receipts.paper.rowError', {
                          row: p.row,
                          reason: t(`receipts.paper.rowReasons.${p.reason}` as MessageKey),
                        })}
                      </li>
                    ))}
                    {problems.length > 20 && <li>…</li>}
                  </ul>
                </>
              )}
            </div>
          )}
          {errors.excel && <ErrorText>{errors.excel}</ErrorText>}
        </div>
      )}

      <CashCheckbox checked={addToCash} onChange={setAddToCash} />

      <Actions submitId="btn-paper-receipts-submit" submitLabel={t('receipts.paper.submit')} onCancel={onCancel} />
    </form>
  );
}

export function detailsFromReceipt(r: IssuedReceipt): PaperDetails {
  return {
    issueDate: r.issueDate || '',
    payerName: r.payerName || '',
    payerFiscalCode: r.payerFiscalCode || '',
    description: r.description || '',
    amount: r.amount > 0 ? String(r.amount).replace('.', ',') : '',
    paymentMethod: r.paymentMethod || 'Contanti',
  };
}

/** I campi da salvare sulla ricevuta (solo questi: il resto resta com'è). */
export type PaperReceiptPatch = Pick<
  IssuedReceipt,
  'issueDate' | 'payerName' | 'payerFiscalCode' | 'description' | 'amount' | 'paymentMethod'
>;

export function patchFromDetails(d: PaperDetails): PaperReceiptPatch {
  return {
    issueDate: d.issueDate,
    payerName: d.payerName.trim(),
    payerFiscalCode: d.payerFiscalCode.trim().toUpperCase() || undefined,
    description: d.description.trim(),
    amount: d.amount.trim() ? readAmount(d.amount) : 0,
    paymentMethod: d.paymentMethod,
  };
}

export function EditPaperReceiptForm({
  receipt,
  onSubmit,
  onCancel,
}: {
  receipt: IssuedReceipt;
  onSubmit(patch: PaperReceiptPatch): void;
  onCancel(): void;
}): JSX.Element {
  const [details, setDetails] = useState<PaperDetails>(() => detailsFromReceipt(receipt));
  const [errors, setErrors] = useState<DetailErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);
  useFocusFirstError(formRef, attempt);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = detailErrors(details, receipt.year, false);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setAttempt((n) => n + 1);
      return;
    }
    onSubmit(patchFromDetails(details));
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="paper-receipt-edit">
      <p className="text-sm text-muted-foreground">{t('receipts.paper.edit.hint')}</p>
      <DetailFields value={details} onChange={setDetails} errors={errors} idPrefix="input-paper-edit" />
      <Actions submitId="btn-paper-edit-submit" submitLabel={t('receipts.paper.edit.submit')} onCancel={onCancel} />
    </form>
  );
}

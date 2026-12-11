// Testata della Cassa (redesign 2b-2a): azione primaria "Registra incasso", "Registra spesa" e il menu "Altro"
// al posto del cassetto "Importa / Google Sheets & Strumenti" (CAS-02…10).
import { useRef, type ChangeEvent, type JSX } from 'react';
import {
  Archive,
  Landmark,
  CopyCheck,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { t } from '../i18n';
import type { AssociationProfile } from '../types';

export type ImportMode = 'append' | 'replace';

export interface CashHeaderProps {
  profile: AssociationProfile;
  duplicateCount: number;
  receiptsCount: number;
  /** Un'operazione Google è in corso: il comando del foglio è disattivato. */
  busy: boolean;
  /** Ci sono movimenti o un fondo iniziale da azzerare. */
  canZero: boolean;
  onAddIncome(): void;
  onAddExpense(): void;
  onOpenDuplicates?(): void;
  onExportExcel(): void;
  /** Esporta in CSV i movimenti mostrati (con i filtri di oggi) — redesign 2b-2c. */
  onExportCsv(): void;
  onImportFile(e: ChangeEvent<HTMLInputElement>, mode: ImportMode): void;
  onDownloadTemplate(): void;
  onSyncSheet(): void;
  onOpenReceiptsRegistry?(): void;
  onArchiveYear?(): void;
  onEditFunds(): void;
  /** Apre la conferma di azzeramento. */
  onZero(): void;
}

/** Le voci del menu "Altro"; `pickFile` apre la scelta del file per l'importazione. */
export function cashMenuItems(p: CashHeaderProps, pickFile: (mode: ImportMode) => void = () => {}): MoreMenuItem[] {
  const year = p.profile.activeYear;
  const items: MoreMenuItem[] = [];
  if (p.onOpenDuplicates) {
    items.push({
      id: 'duplicates',
      domId: 'btn-cashflow-open-duplicates-modal',
      label:
        p.duplicateCount > 0 ? t('cash.more.duplicatesCount', { count: p.duplicateCount }) : t('cash.more.duplicates'),
      icon: CopyCheck,
      onSelect: p.onOpenDuplicates,
    });
  }
  items.push(
    { id: 'export', label: t('cash.more.exportExcel'), icon: FileSpreadsheet, onSelect: p.onExportExcel },
    { id: 'export-csv', label: t('cash.more.exportCsv'), icon: FileText, onSelect: p.onExportCsv },
    { id: 'import', label: t('cash.more.importAppend'), icon: Upload, onSelect: () => pickFile('append') },
    { id: 'import-replace', label: t('cash.more.importReplace'), icon: Upload, onSelect: () => pickFile('replace') },
    { id: 'template', label: t('cash.more.template'), icon: Download, onSelect: p.onDownloadTemplate },
    {
      id: 'sheet',
      label: t(p.profile.accountingGoogleSheetId ? 'cash.more.sheetUpdate' : 'cash.more.sheetSave'),
      icon: HardDrive,
      onSelect: p.onSyncSheet,
      disabled: p.busy,
    },
  );
  const sheetUrl = p.profile.accountingGoogleSheetUrl;
  if (sheetUrl) {
    items.push({
      id: 'sheet-open',
      label: t('cash.more.sheetOpen'),
      icon: ExternalLink,
      onSelect: () => window.open(sheetUrl, '_blank', 'noopener'),
    });
  }
  if (p.onOpenReceiptsRegistry) {
    items.push({
      id: 'receipts',
      label: t('cash.more.receipts', { count: p.receiptsCount }),
      icon: Printer,
      onSelect: p.onOpenReceiptsRegistry,
    });
  }
  items.push({ id: 'funds', label: t('cash.more.funds'), icon: Landmark, onSelect: p.onEditFunds });
  if (p.onArchiveYear) {
    items.push({ id: 'archive', label: t('cash.more.archive', { year }), icon: Archive, onSelect: p.onArchiveYear });
  }
  if (p.canZero) {
    items.push({ id: 'zero', label: t('cash.more.zero', { year }), icon: RotateCcw, tone: 'danger', onSelect: p.onZero });
  }
  return items;
}

export function CashHeader(props: CashHeaderProps): JSX.Element {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const modeRef = useRef<ImportMode>('append');
  const pickFile = (mode: ImportMode) => {
    modeRef.current = mode;
    fileRef.current?.click();
  };

  return (
    <div data-testid="cash-header" className="flex flex-wrap items-center gap-2">
      <Button id="btn-cashflow-add-transaction" icon={Plus} onClick={props.onAddIncome}>
        {t('cash.header.addIncome')}
      </Button>
      <Button id="btn-cashflow-add-expense" variant="secondary" icon={Minus} onClick={props.onAddExpense}>
        {t('cash.header.addExpense')}
      </Button>
      <MoreMenu items={cashMenuItems(props, pickFile)} />
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => props.onImportFile(e, modeRef.current)}
      />
    </div>
  );
}

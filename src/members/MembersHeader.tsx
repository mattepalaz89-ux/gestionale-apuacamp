// Testata di Soci (redesign 2b-5a, scelte 1–2): "Nuovo socio", "Rinnovi (n)" (porta a Tessere e rinnovi, 2b-6a T7)
// e il menu "Altro" al posto del cassetto "Importa / Google Form & Excel" (SOC-01…09, 11).
import { useRef, type ChangeEvent, type JSX } from 'react';
import {
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  IdCard,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { t } from '../i18n';

export interface MembersHeaderProps {
  /** Soci da rinnovare: "Rinnovi (n)" porta a Tessere e rinnovi con "Da rinnovare". */
  renewalCount: number;
  membersCount: number;
  /** C'è un foglio Google dei soci collegato. */
  hasSheet: boolean;
  onNewMember(): void;
  onOpenRenewals(): void;
  onOpenForm(): void;
  onImportFile(e: ChangeEvent<HTMLInputElement>): void;
  onDownloadTemplate(): void;
  onExportCsv(): void;
  onOpenSheet(): void;
  onOpenDigitalCardDesigner?(): void;
  /** Apre la conferma per svuotare l'anagrafica. */
  onClearRegistry(): void;
}

/** Le voci del menu "Altro"; `pickFile` apre la scelta del file da importare. */
export function membersMenuItems(p: MembersHeaderProps, pickFile: () => void = () => {}): MoreMenuItem[] {
  const items: MoreMenuItem[] = [
    { id: 'form', label: t('members.more.form'), icon: FileText, onSelect: p.onOpenForm },
    { id: 'import', label: t('members.more.import'), icon: Upload, onSelect: pickFile },
    { id: 'template', label: t('members.more.template'), icon: Download, onSelect: p.onDownloadTemplate },
    { id: 'export-csv', label: t('members.more.exportCsv'), icon: FileSpreadsheet, onSelect: p.onExportCsv },
  ];
  if (p.hasSheet) {
    items.push({ id: 'sheet-open', label: t('members.more.sheetOpen'), icon: ExternalLink, onSelect: p.onOpenSheet });
  }
  if (p.onOpenDigitalCardDesigner) {
    items.push({
      id: 'card-designer',
      domId: 'btn-open-digital-card-designer',
      label: t('members.more.cardDesigner'),
      icon: IdCard,
      onSelect: p.onOpenDigitalCardDesigner,
    });
  }
  if (p.membersCount > 0) {
    items.push({
      id: 'clear',
      label: t('members.more.clear'),
      icon: Trash2,
      tone: 'danger',
      onSelect: p.onClearRegistry,
    });
  }
  return items;
}

export function MembersHeader(props: MembersHeaderProps): JSX.Element {
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div data-testid="members-header" className="flex flex-wrap items-center gap-2">
      <Button id="btn-members-new-member" icon={UserPlus} onClick={props.onNewMember}>
        {t('members.header.newMember')}
      </Button>
      <Button id="btn-members-open-renewals" variant="secondary" icon={CreditCard} onClick={props.onOpenRenewals}>
        {t('members.header.renewals', { count: props.renewalCount })}
      </Button>
      <MoreMenu items={membersMenuItems(props, () => fileRef.current?.click())} />
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={props.onImportFile}
      />
    </div>
  );
}

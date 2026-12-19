// Testata di Ricevute (redesign 2b-7): "Nuova ricevuta" e il menu "Altro" (RCF-03, RCF-04, collegamento ai modelli).
import type { JSX } from 'react';
import { FileSpreadsheet, ListOrdered, NotebookPen, Plus, Stamp } from 'lucide-react';
import { Button } from '../ui/Button';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { t } from '../i18n';

export interface ReceiptsHeaderProps {
  onNewReceipt(): void;
  onExport(): void;
  onOpenRules(): void;
  onOpenTemplates(): void;
  /** Pacchetto E-1: ricevute scritte su carta. */
  onOpenPaper(): void;
}

export function receiptsMenuItems(p: ReceiptsHeaderProps): MoreMenuItem[] {
  return [
    {
      id: 'paper',
      domId: 'btn-receipts-paper',
      label: t('receipts.more.paper'),
      icon: NotebookPen,
      onSelect: p.onOpenPaper,
    },
    {
      id: 'export',
      domId: 'btn-receipts-export',
      label: t('receipts.more.export'),
      icon: FileSpreadsheet,
      onSelect: p.onExport,
    },
    {
      id: 'rules',
      domId: 'btn-receipts-rules',
      label: t('receipts.more.rules'),
      icon: ListOrdered,
      onSelect: p.onOpenRules,
    },
    { id: 'templates', label: t('receipts.more.templates'), icon: Stamp, onSelect: p.onOpenTemplates },
  ];
}

export function ReceiptsHeader(props: ReceiptsHeaderProps): JSX.Element {
  return (
    <div data-testid="receipts-header" className="flex flex-wrap items-center gap-2">
      <Button id="btn-receipts-new" icon={Plus} onClick={props.onNewReceipt}>
        {t('receipts.header.newReceipt')}
      </Button>
      <MoreMenu items={receiptsMenuItems(props)} />
    </div>
  );
}

// Comandi della pagina Andamento (redesign 2b-3, INT-13): "Esporta contabilità".
import type { JSX } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Button } from '../ui/Button';
import { t } from '../i18n';

export interface TrendToolbarProps {
  onExportExcel(): void;
  busy?: boolean;
}

export function TrendToolbar({ onExportExcel, busy = false }: TrendToolbarProps): JSX.Element {
  return (
    <div className="flex justify-end">
      <Button
        id="btn-trend-export-excel"
        variant="secondary"
        icon={FileSpreadsheet}
        loading={busy}
        onClick={onExportExcel}
      >
        {t('trend.exportExcel')}
      </Button>
    </div>
  );
}

// Anno appena aperto, senza soci né movimenti (redesign 2b-3, CRU-05).
import type { JSX } from 'react';
import { Download, Users } from 'lucide-react';
import { Button } from '../ui/Button';
import { t } from '../i18n';

export interface NewYearNoticeProps {
  year: number;
  onDownloadTemplate(): void;
  onOpenMembers(): void;
}

export function NewYearNotice({ year, onDownloadTemplate, onOpenMembers }: NewYearNoticeProps): JSX.Element {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface p-4">
      <p className="text-sm text-foreground">{t('trend.newYear.text', { year })}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={Download} onClick={onDownloadTemplate}>
          {t('trend.newYear.template')}
        </Button>
        <Button icon={Users} onClick={onOpenMembers}>
          {t('trend.newYear.members')}
        </Button>
      </div>
    </section>
  );
}

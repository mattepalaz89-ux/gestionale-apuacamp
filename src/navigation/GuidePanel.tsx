import type { JSX } from 'react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { t } from '../i18n';
import { getPageGuide } from '../utils/pageGuides';
import type { ViewId } from './sections';

export interface GuidePanelProps {
  open: boolean;
  view: ViewId;
  onClose: () => void;
  onOpenFullManual: () => void;
}

/** Pannello "?" con la guida della pagina e il collegamento alla guida completa. */
export function GuidePanel({ open, view, onClose, onOpenFullManual }: GuidePanelProps): JSX.Element {
  // Le scadenze stanno oggi nella pagina Andamento: stessa guida.
  const guide = getPageGuide(view === 'deadlines' ? 'dashboard' : view);
  return (
    <SidePanel open={open} title={t('nav.guide.button')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <h3 className="text-base font-semibold text-foreground">{guide.title}</h3>
        <p className="text-sm text-muted-foreground">{guide.overview}</p>
        <ul className="flex list-disc flex-col gap-2 pl-6 text-sm text-foreground">
          {guide.features.map((f) => (
            <li key={f.title}>{f.title}</li>
          ))}
        </ul>
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenFullManual();
              onClose();
            }}
          >
            {t('nav.guide.full')}
          </Button>
        </div>
      </div>
    </SidePanel>
  );
}

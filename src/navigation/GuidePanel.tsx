import type { JSX } from 'react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { t } from '../i18n';
import { getPageGuide } from '../utils/pageGuides';
import { PAGE_GUIDES } from './guides';
import type { AppIntent, SectionId, ViewId } from './sections';

export interface GuidePanelProps {
  open: boolean;
  sectionId: SectionId;
  view: ViewId;
  onClose: () => void;
  onOpenFullManual: () => void;
  onRunIntent: (intent: AppIntent) => void;
}

/** Pannello "?" con la guida della pagina e il collegamento alla guida completa. */
export function GuidePanel({ open, sectionId, view, onClose, onOpenFullManual, onRunIntent }: GuidePanelProps): JSX.Element {
  const items = PAGE_GUIDES[sectionId];
  // Le scadenze stanno oggi nella pagina Andamento: stessa guida.
  const guide = getPageGuide(view === 'deadlines' ? 'dashboard' : view);
  return (
    <SidePanel open={open} title={t('nav.guide.button')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {items ? (
          <>
            <h3 className="text-base font-semibold text-foreground">{t('nav.guide.whatYouCanDo')}</h3>
            <ul className="flex flex-col gap-2 text-base text-foreground">
              {items.map((item) => {
                const intent = item.intent;
                return (
                  <li key={item.textKey}>
                    {intent ? (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          onRunIntent(intent);
                          onClose();
                        }}
                      >
                        {t(item.textKey)}
                      </Button>
                    ) : (
                      <p className="px-4 py-2">{t(item.textKey)}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <>
            <h3 className="text-base font-semibold text-foreground">{guide.title}</h3>
            <p className="text-sm text-muted-foreground">{guide.overview}</p>
            <ul className="flex list-disc flex-col gap-2 pl-6 text-sm text-foreground">
              {guide.features.map((f) => (
                <li key={f.title}>{f.title}</li>
              ))}
            </ul>
          </>
        )}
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

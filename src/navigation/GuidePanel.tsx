import type { JSX } from 'react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { t } from '../i18n';
import { PAGE_GUIDES } from './guides';
import type { AppIntent, SectionId } from './sections';

export interface GuidePanelProps {
  open: boolean;
  sectionId: SectionId;
  onClose: () => void;
  onOpenFullManual: () => void;
  onRunIntent: (intent: AppIntent) => void;
}

/** Pannello "?" con la guida della pagina e il collegamento alla guida completa. */
export function GuidePanel({ open, sectionId, onClose, onOpenFullManual, onRunIntent }: GuidePanelProps): JSX.Element {
  const items = PAGE_GUIDES[sectionId];
  return (
    <SidePanel open={open} title={t('nav.guide.button')} onClose={onClose}>
      <div className="flex flex-col gap-4">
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

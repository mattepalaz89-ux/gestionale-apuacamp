// Guida completa (redesign D-8, GUI-02): tutte le pagine o una, ricerca, «Apri», stampa.
import { useState, type JSX } from 'react';
import { ArrowRight, Printer } from 'lucide-react';
import { SidePanel } from '../ui/SidePanel';
import { Button } from '../ui/Button';
import { CONTROL_CLASS, Field } from '../ui/Field';
import { t } from '../i18n';
import { fullGuideSections } from './fullGuide';
import { SECTIONS, getSection, type AppIntent, type SectionId } from './sections';

export interface FullGuidePanelProps {
  open: boolean;
  onClose: () => void;
  onOpenSection: (id: SectionId) => void;
  onRunIntent: (intent: AppIntent) => void;
}

export function FullGuidePanel({ open, onClose, onOpenSection, onRunIntent }: FullGuidePanelProps): JSX.Element {
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<SectionId | 'all'>('all');
  const sections = fullGuideSections(query, only);

  return (
    <SidePanel
      open={open}
      size="wide"
      title={t('nav.guide.full')}
      onClose={onClose}
      footer={
        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
          {t('nav.guide.print')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-base text-muted-foreground">{t('nav.guide.fullIntro')}</p>
        <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('nav.guide.search')}>
            {(control) => (
              <input
                {...control}
                type="search"
                value={query}
                placeholder={t('nav.guide.searchPlaceholder')}
                onChange={(e) => setQuery(e.target.value)}
                className={CONTROL_CLASS}
              />
            )}
          </Field>
          <Field label={t('nav.guide.page')}>
            {(control) => (
              <select
                {...control}
                value={only}
                onChange={(e) => setOnly(e.target.value as SectionId | 'all')}
                className={CONTROL_CLASS}
              >
                <option value="all">{t('nav.guide.allPages')}</option>
                {SECTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(s.titleKey)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        {sections.length === 0 ? (
          <p role="status" className="text-base text-muted-foreground">
            {t('nav.guide.empty', { query })}
          </p>
        ) : (
          <div className="flex flex-col gap-4" data-testid="full-guide">
            {sections.map(({ id, items }) => {
              const title = t(getSection(id).titleKey);
              return (
                <section
                  key={id}
                  aria-labelledby={`full-guide-${id}`}
                  className="flex flex-col gap-2 rounded-card border border-border p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <h3 id={`full-guide-${id}`} className="text-base font-semibold">
                      {title}
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={ArrowRight}
                      className="no-print"
                      onClick={() => {
                        onOpenSection(id);
                        onClose();
                      }}
                    >
                      {t('nav.guide.openPage', { page: title })}
                    </Button>
                  </div>
                  <ul className="flex list-disc flex-col gap-1 pl-6 text-base">
                    {items.map((item) => {
                      const intent = item.intent;
                      return (
                        <li key={item.textKey}>
                          {intent ? (
                            <button
                              type="button"
                              className="min-h-11 text-left text-primary underline"
                              onClick={() => {
                                onRunIntent(intent);
                                onClose();
                              }}
                            >
                              {t(item.textKey)}
                            </button>
                          ) : (
                            t(item.textKey)
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </SidePanel>
  );
}

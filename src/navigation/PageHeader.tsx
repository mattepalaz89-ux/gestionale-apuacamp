import type { JSX, ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { IconButton } from '../ui/Button';
import { t } from '../i18n';
import { getSection, type SectionId } from './sections';

export interface PageHeaderProps {
  sectionId: SectionId;
  onOpenGuide: () => void;
  /** Controlli a destra (anno, salvataggio, annulla/ripeti). */
  children?: ReactNode;
}

/** Intestazione di ogni pagina (spec §7.4): icona, titolo, "?" discreto, controlli. */
export function PageHeader({ sectionId, onOpenGuide, children }: PageHeaderProps): JSX.Element {
  const section = getSection(sectionId);
  return (
    <header className="no-print flex flex-wrap items-center gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <Icon icon={section.icon} size="md" className="text-primary" />
        <h1 className="truncate text-xl font-semibold text-foreground">{t(section.titleKey)}</h1>
        <IconButton icon={CircleHelp} label={t('nav.guide.button')} variant="ghost" onClick={onOpenGuide} />
      </div>
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

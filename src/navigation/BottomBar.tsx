import type { JSX } from 'react';
import { CirclePlus, Menu, type LucideIcon } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import { BOTTOM_BAR, getSection, type BottomBarItem, type SectionId } from './sections';
import type { BadgeCounts } from './SectionNav';

export interface BottomBarProps {
  activeSectionId: SectionId;
  badges: BadgeCounts;
  onNavigate: (id: SectionId) => void;
  onQuickIncome: () => void;
  onOpenMenu: () => void;
  menuOpen: boolean;
}

// Etichette brevi della barra: la voce Oggi, Eventi e Andamento hanno un nome corto proprio.
const SHORT_LABEL: Partial<Record<SectionId, () => string>> = {
  oggi: () => t('nav.bottom.oggi'),
  eventi: () => t('nav.bottom.eventi'),
  andamento: () => t('nav.bottom.andamento'),
};

const ITEM_BASE =
  'relative flex flex-1 min-h-11 flex-col items-center justify-center gap-1 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** Barra in basso del telefono (spec §7.2): Oggi · Eventi · + Incasso · Andamento · Menu. */
export function BottomBar({
  activeSectionId,
  badges,
  onNavigate,
  onQuickIncome,
  onOpenMenu,
  menuOpen,
}: BottomBarProps): JSX.Element {
  const render = (item: BottomBarItem): JSX.Element => {
    if (item.kind === 'quick-income') {
      return <Item key="quick-income" icon={CirclePlus} label={t('nav.bottom.quickIncome')} onClick={onQuickIncome} />;
    }
    if (item.kind === 'menu') {
      return (
        <Item key="menu" icon={Menu} label={t('nav.bottom.menu')} onClick={onOpenMenu} expanded={menuOpen} />
      );
    }
    const section = getSection(item.sectionId);
    const count = section.badge ? badges[section.badge] ?? 0 : 0;
    return (
      <Item
        key={section.id}
        icon={section.icon}
        label={SHORT_LABEL[section.id]?.() ?? t(section.titleKey)}
        count={count}
        active={section.id === activeSectionId}
        onClick={() => onNavigate(section.id)}
      />
    );
  };

  return (
    <nav
      aria-label={t('nav.bottomLabel')}
      className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface lg:hidden"
    >
      {BOTTOM_BAR.map(render)}
    </nav>
  );
}

interface ItemProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  count?: number;
  active?: boolean;
  expanded?: boolean;
}

function Item({ icon, label, onClick, count = 0, active = false, expanded }: ItemProps): JSX.Element {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      aria-expanded={expanded}
      className={`${ITEM_BASE} ${active ? 'text-primary font-medium' : 'text-muted-foreground hover:text-foreground'}`}
      onClick={onClick}
    >
      <Icon icon={icon} size="md" />
      <span>{label}</span>
      {count > 0 && (
        <span className="absolute top-1 left-1/2 ml-1 min-w-4 rounded-full bg-primary px-1 text-center text-xs tabular-nums text-on-primary">
          {count}
        </span>
      )}
    </button>
  );
}

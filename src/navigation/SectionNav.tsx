import { useId, type JSX } from 'react';
import { Icon } from '../ui/Icon';
import { t } from '../i18n';
import { sectionsByCategory, type BadgeSource, type Category, type Section, type SectionId } from './sections';

/** Numeri da mostrare accanto alle voci (notifiche, soci, tessere attive...). */
export type BadgeCounts = Partial<Record<BadgeSource, number>>;

export interface SectionNavProps {
  activeSectionId: SectionId;
  badges: BadgeCounts;
  onNavigate: (id: SectionId) => void;
}

const ITEM_BASE =
  'relative flex w-full min-h-11 items-center gap-3 rounded-md px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';
const ITEM_IDLE = 'text-foreground hover:bg-surface-muted';
const ITEM_ACTIVE =
  'bg-primary-soft text-primary font-medium before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary';

/** Le categorie senza etichetta e consecutive (Oggi, Andamento) formano un solo gruppo in cima. */
function renderGroups(): { category: Category; sections: Section[] }[] {
  const groups: { category: Category; sections: Section[] }[] = [];
  for (const group of sectionsByCategory()) {
    const last = groups[groups.length - 1];
    if (last && !last.category.titleKey && !group.category.titleKey) {
      last.sections = [...last.sections, ...group.sections];
    } else {
      groups.push({ ...group });
    }
  }
  return groups;
}

/** Menu delle sezioni raggruppate per categoria (spec §7.1). Unica fonte: sections.ts. */
export function SectionNav({ activeSectionId, badges, onNavigate }: SectionNavProps): JSX.Element {
  const idPrefix = useId();
  return (
    <nav aria-label={t('nav.mainLabel')} className="flex flex-col gap-4">
      {renderGroups().map(({ category, sections }) => {
        const headingId = `${idPrefix}-${category.id}`;
        return (
          <div key={category.id} className="flex flex-col gap-1">
            {category.titleKey && (
              <p id={headingId} className="px-3 text-xs font-semibold text-muted-foreground">
                {t(category.titleKey)}
              </p>
            )}
            <ul className="flex flex-col gap-1" aria-labelledby={category.titleKey ? headingId : undefined}>
              {sections.map((section) => {
                const active = section.id === activeSectionId;
                const count = section.badge ? badges[section.badge] ?? 0 : 0;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      className={`${ITEM_BASE} ${active ? ITEM_ACTIVE : ITEM_IDLE}`}
                      onClick={() => onNavigate(section.id)}
                    >
                      <Icon icon={section.icon} size="md" />
                      <span className="flex-1 truncate">{t(section.titleKey)}</span>
                      {count > 0 && (
                        <span className="rounded-full bg-surface-muted px-2 text-xs tabular-nums text-muted-foreground">
                          {count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

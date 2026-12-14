// Testata di Tessere e rinnovi (redesign 2b-6a, scelta 2): "Nuova tessera" e il menu "Altro" (TES-01, 09, 10).
import type { JSX } from 'react';
import { IdCard, Plus, Users } from 'lucide-react';
import { Button } from '../ui/Button';
import { MoreMenu, type MoreMenuItem } from '../ui/MoreMenu';
import { t } from '../i18n';

export interface CardsHeaderProps {
  onNewCard(): void;
  /** Modello della tessera digitale (finestra condivisa con Soci). */
  onOpenDesigner?(): void;
  onOpenMembers(): void;
}

export function cardsMenuItems(p: CardsHeaderProps): MoreMenuItem[] {
  const items: MoreMenuItem[] = [];
  if (p.onOpenDesigner) {
    items.push({ id: 'designer', label: t('cards.more.designer'), icon: IdCard, onSelect: p.onOpenDesigner });
  }
  items.push({ id: 'members', label: t('cards.more.members'), icon: Users, onSelect: p.onOpenMembers });
  return items;
}

export function CardsHeader(props: CardsHeaderProps): JSX.Element {
  return (
    <div data-testid="cards-header" className="flex flex-wrap items-center gap-2">
      <Button id="btn-cards-new-card" icon={Plus} onClick={props.onNewCard}>
        {t('cards.header.newCard')}
      </Button>
      <MoreMenu items={cardsMenuItems(props)} />
    </div>
  );
}

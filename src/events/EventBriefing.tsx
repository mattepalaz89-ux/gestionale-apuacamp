// Briefing di sicurezza della pagina Eventi (redesign 2b-1c): numeri sempre visibili, dettagli a richiesta.
import { useId, useState, type JSX, type ReactNode } from 'react';
import { CameraOff, ChevronDown, ChevronUp, CreditCard, HeartPulse, ShieldCheck, StickyNote } from 'lucide-react';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { StatusBadge } from '../ui/StatusBadge';
import { t, tPlural } from '../i18n';
import type { PreEventBriefing, PreEventParticipantAlert } from '../types';

export interface EventBriefingProps {
  briefing: PreEventBriefing;
  /** Il pulsante della tessera c'è solo se l'iscrizione esiste ancora. */
  canOpenCard(bookingId: string): boolean;
  /** Apre la finestra tessera di oggi per l'iscrizione. */
  onOpenCard(bookingId: string): void;
  /** Dettagli aperti all'inizio; predefinito false (come oggi). */
  defaultOpen?: boolean;
}

function Group({
  title,
  items,
  empty,
  render,
}: {
  title: string;
  items: PreEventParticipantAlert[];
  empty: string;
  render(p: PreEventParticipantAlert): ReactNode;
}): JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold text-foreground">
        {title} ({items.length})
      </h4>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2 text-sm text-foreground">
          {items.map((p) => (
            <li key={p.bookingId} className="min-w-0">
              {render(p)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Line({ name, children }: { name: string; children: ReactNode }): JSX.Element {
  return (
    <p>
      <span className="font-semibold">{name}</span>: <span className="break-words">{children}</span>
    </p>
  );
}

export function EventBriefing({ briefing, canOpenCard, onOpenCard, defaultOpen = false }: EventBriefingProps): JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  const detailsId = useId();
  const cards = briefing.missingOrExpiredCardList;
  const allergies = briefing.allergiesList;
  const notes = briefing.specialNeedsList;
  const noPhoto = briefing.noPhotoConsentList;
  const nothingToFlag = cards.length + allergies.length + notes.length + noPhoto.length === 0;

  return (
    <section data-testid="events-briefing" className="rounded-card border border-border bg-surface">
      <div className="flex flex-col gap-3 px-4 py-3">
        <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Icon icon={ShieldCheck} />
          {tPlural('events.briefing.title', briefing.totalConfirmed)}
        </h3>
        {briefing.totalConfirmed === 0 ? (
          <p className="text-sm text-muted-foreground">{t('events.briefing.noConfirmed')}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {nothingToFlag && <StatusBadge tone="success">{t('events.briefing.allGood')}</StatusBadge>}
            {cards.length > 0 && (
              <StatusBadge tone="danger" icon={CreditCard}>
                {t('events.briefing.cardsCount', { count: String(cards.length) })}
              </StatusBadge>
            )}
            {allergies.length > 0 && (
              <StatusBadge tone="warning" icon={HeartPulse}>
                {t('events.briefing.allergiesCount', { count: String(allergies.length) })}
              </StatusBadge>
            )}
            {notes.length > 0 && (
              <StatusBadge tone="info" icon={StickyNote}>
                {t('events.briefing.notesCount', { count: String(notes.length) })}
              </StatusBadge>
            )}
            {noPhoto.length > 0 && (
              <StatusBadge tone="warning" icon={CameraOff}>
                {t('events.briefing.noPhotoCount', { count: String(noPhoto.length) })}
              </StatusBadge>
            )}
            <Button
              variant="ghost"
              icon={open ? ChevronUp : ChevronDown}
              aria-expanded={open}
              aria-controls={open ? detailsId : undefined}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? t('events.briefing.hide') : t('events.briefing.show')}
            </Button>
          </div>
        )}
      </div>

      {briefing.totalConfirmed > 0 && open && (
        <div id={detailsId} className="grid grid-cols-1 gap-4 border-t border-border p-4 md:grid-cols-2 lg:grid-cols-4">
          <Group
            title={t('events.briefing.cards')}
            items={cards}
            empty={t('events.briefing.cardsEmpty')}
            render={(p) => (
              <div className="flex flex-col items-start gap-2">
                <Line name={p.childName}>{p.cardDetails}</Line>
                {canOpenCard(p.bookingId) && (
                  <Button
                    variant="secondary"
                    icon={CreditCard}
                    aria-label={t('events.briefing.insertCardFor', { name: p.childName })}
                    onClick={() => onOpenCard(p.bookingId)}
                  >
                    {t('events.briefing.insertCard')}
                  </Button>
                )}
              </div>
            )}
          />
          <Group
            title={t('events.briefing.allergies')}
            items={allergies}
            empty={t('events.briefing.allergiesEmpty')}
            render={(p) => <Line name={p.childName}>{p.allergies}</Line>}
          />
          <Group
            title={t('events.briefing.notes')}
            items={notes}
            empty={t('events.briefing.notesEmpty')}
            render={(p) => <Line name={p.childName}>{p.specialConditions}</Line>}
          />
          <Group
            title={t('events.briefing.noPhoto')}
            items={noPhoto}
            empty={t('events.briefing.noPhotoEmpty')}
            render={(p) => <Line name={p.childName}>{t('events.briefing.doNotPhoto')}</Line>}
          />
        </div>
      )}
    </section>
  );
}

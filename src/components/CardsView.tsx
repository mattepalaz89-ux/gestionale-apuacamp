// Tessere e rinnovi (redesign 2b-6a, TES-01…10): testata, quattro numeri, filtri ed elenco delle tessere; "Assegna
// numero" / "Modifica tessera", "Rinnova" e "Nuova tessera" nei pannelli laterali. È l'unica vista dei rinnovi:
// "Rinnovi (n)" di Soci porta qui con "Da rinnovare" (T7). Le regole stanno in src/cards e src/members.
import { useEffect, useMemo, useState, type JSX } from 'react';
import type { AssociationProfile, CashTransaction, EventBooking, EventItem, Member, StaffMember } from '../types';
import { t } from '../i18n';
import { todayIso } from '../utils/dates';
import { newId } from '../utils/ids';
import { getInsuranceDisplayLabel } from '../utils/digitalCard';
import { useToast } from '../ui/Toast';
import { SidePanel } from '../ui/SidePanel';
import { DESKTOP_QUERY, useMediaQuery } from '../navigation/useMediaQuery';
import { CardsHeader } from '../cards/CardsHeader';
import { CardsSummary } from '../cards/CardsSummary';
import { CardsFilterBar } from '../cards/CardsFilterBar';
import { CardsList, type CardRowHandlers } from '../cards/CardsList';
import { CardEditForm } from '../cards/CardEditForm';
import { cardEditFormFor, cardEditTransaction, editedCard, type CardEditValues } from '../cards/cardEdit';
import { NO_CARDS_FILTERS, cardsStats, filterCards, type CardsFilters } from '../cards/cardsRegistry';
import { DEFAULT_MEMBER_SORT, MEMBERS_PAGE_SIZE, type MemberSort } from '../members/registry';
import { ageGroupOptions, cardTypeOptions } from '../members/options';
import { MemberForm } from '../members/MemberForm';
import { RenewCardForm } from '../members/RenewCardForm';
import { renewalFormFor, renewalTransaction, renewedMember, type RenewalFormValues } from '../members/renewal';
import { memberFromForm, newMemberForm, newMemberTransaction, type MemberFormValues } from '../members/memberForm';

/** Comandi che arrivano da Soci ("Rinnovi (n)") e dalla ricerca delle funzioni ("Rinnova tessera"). */
export type CardsRequestIntent = 'cards-to-renew';

const NONE_EVENTS: EventItem[] = [];
const NONE_STAFF: StaffMember[] = [];
const NONE_TX: CashTransaction[] = [];

/** Ultima richiesta eseguita: se la pagina si rimonta, non si riapplica. */
let lastCardsRequest = 0;

export interface CardsViewProps {
  members: Member[];
  bookings: EventBooking[];
  /** Eventi, staff e movimenti: servono a capire chi ha la tessera «da saldare» (patch C-1). */
  events?: EventItem[];
  staff?: StaffMember[];
  transactions?: CashTransaction[];
  profile: AssociationProfile;
  onUpdateMember(member: Member): void;
  onAddMember(member: Omit<Member, 'id'>): Member | void;
  onAddTransaction(tx: Omit<CashTransaction, 'id'>): void;
  onOpenDigitalCardModal?(member?: Member): void;
  onSelectMemberForReceipt(member: Member): void;
  onNavigateToMembers(): void;
  cardsRequest?: { intent: CardsRequestIntent; seq: number } | null;
}

export function CardsView({
  members,
  bookings,
  events = NONE_EVENTS,
  staff = NONE_STAFF,
  transactions = NONE_TX,
  profile,
  onUpdateMember,
  onAddMember,
  onAddTransaction,
  onOpenDigitalCardModal,
  onSelectMemberForReceipt,
  onNavigateToMembers,
  cardsRequest = null,
}: CardsViewProps): JSX.Element {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const toast = useToast();
  const [filters, setFiltersState] = useState<CardsFilters>(NO_CARDS_FILTERS);
  const [sort, setSortState] = useState<MemberSort>(DEFAULT_MEMBER_SORT);
  const [limit, setLimit] = useState(MEMBERS_PAGE_SIZE);
  const [editing, setEditing] = useState<Member | null>(null);
  const [renewing, setRenewing] = useState<Member | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);

  const setFilters = (f: CardsFilters) => {
    setFiltersState(f);
    setLimit(MEMBERS_PAGE_SIZE);
  };
  const setSort = (s: MemberSort) => {
    setSortState(s);
    setLimit(MEMBERS_PAGE_SIZE);
  };

  const today = new Date();
  const cardTypes = useMemo(() => cardTypeOptions(profile), [profile]);
  const ageGroups = useMemo(() => ageGroupOptions(profile), [profile]);
  const coverages = useMemo(
    () => cardTypes.map((c) => ({ id: c.id, label: getInsuranceDisplayLabel(c.id, profile) })),
    [cardTypes, profile],
  );
  const settleCtx = useMemo(
    () => ({ bookings, events, staff, transactions }),
    [bookings, events, staff, transactions],
  );
  const stats = useMemo(() => cardsStats(members, settleCtx, new Date()), [members, settleCtx]);
  const rows = useMemo(
    () => filterCards(members, settleCtx, filters, sort, new Date()),
    [members, settleCtx, filters, sort],
  );

  // "Rinnovi (n)" di Soci e "Rinnova tessera" della ricerca: una volta per richiesta.
  useEffect(() => {
    if (!cardsRequest || cardsRequest.seq <= lastCardsRequest) return;
    lastCardsRequest = cardsRequest.seq;
    setFilters({ ...NO_CARDS_FILTERS, status: 'toRenew' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardsRequest]);

  const handlers: CardRowHandlers = {
    onRenew: setRenewing,
    onEdit: setEditing,
    onDigitalCard: onOpenDigitalCardModal ? (m) => onOpenDigitalCardModal(m) : undefined,
    onReceipt: onSelectMemberForReceipt,
  };

  // "Modifica tessera" / "Assegna numero": stesse regole della finestra di prima (src/cards/cardEdit.ts).
  const handleSaveCard = (v: CardEditValues) => {
    if (!editing) return;
    const updated = editedCard(editing, v, profile, newId('ch'));
    onUpdateMember(updated);
    const tx = cardEditTransaction(v, editing, profile);
    if (tx) onAddTransaction(tx);
    setEditing(null);
    toast.show({ message: t('cards.edit.saved', { name: updated.childName }) });
  };

  // "Rinnova": lo stesso pannello di Soci (src/members/renewal.ts), senza il Foglio Google, come prima in Tessere.
  const handleRenew = (v: RenewalFormValues) => {
    if (!renewing) return;
    const updated = renewedMember(renewing, v, profile, newId('ch'));
    onUpdateMember(updated);
    const tx = renewalTransaction(v, renewing);
    if (tx) onAddTransaction(tx);
    setRenewing(null);
    toast.show({ message: t('members.renew.saved', { name: updated.childName, date: updated.expiryDate }) });
  };

  // "Nuova tessera": il modulo "Nuovo socio" di Soci (src/members/memberForm.ts).
  const handleAddMember = (v: MemberFormValues) => {
    const payload = memberFromForm(v, undefined, todayIso());
    const created = onAddMember(payload);
    const tx = newMemberTransaction(v, created ? created.id : undefined);
    if (tx) onAddTransaction(tx);
    setIsNewOpen(false);
    toast.show({ message: t('members.editor.savedNew', { name: payload.childName, date: payload.expiryDate }) });
  };

  return (
    <div className="space-y-6">
      <CardsHeader
        onNewCard={() => setIsNewOpen(true)}
        onOpenDesigner={onOpenDigitalCardModal ? () => onOpenDigitalCardModal() : undefined}
        onOpenMembers={onNavigateToMembers}
      />
      <CardsSummary stats={stats} />
      <section data-testid="cards-registry" className="space-y-4">
        <CardsFilterBar
          filters={filters}
          sort={sort}
          isDesktop={isDesktop}
          coverages={coverages}
          total={members.length}
          onChange={setFilters}
          onSortChange={setSort}
        />
        <CardsList
          rows={rows}
          total={members.length}
          bookings={bookings}
          isDesktop={isDesktop}
          profile={profile}
          today={today}
          limit={limit}
          onShowMore={() => setLimit((l) => l + MEMBERS_PAGE_SIZE)}
          handlers={handlers}
          onClearFilters={() => setFilters(NO_CARDS_FILTERS)}
          onNewCard={() => setIsNewOpen(true)}
        />
      </section>

      <SidePanel
        open={editing !== null}
        title={t('cards.edit.title', { name: editing?.childName ?? '' })}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <CardEditForm
            key={editing.id}
            member={editing}
            initial={cardEditFormFor(editing, profile, todayIso())}
            cardTypes={cardTypes}
            profile={profile}
            onSubmit={handleSaveCard}
            onCancel={() => setEditing(null)}
          />
        )}
      </SidePanel>

      <SidePanel
        open={renewing !== null}
        title={t('members.renew.title', { name: renewing?.childName ?? '' })}
        onClose={() => setRenewing(null)}
      >
        {renewing && (
          <RenewCardForm
            key={renewing.id}
            member={renewing}
            initial={renewalFormFor(renewing, profile, todayIso())}
            cardTypes={cardTypes}
            profile={profile}
            onSubmit={handleRenew}
            onCancel={() => setRenewing(null)}
          />
        )}
      </SidePanel>

      <SidePanel open={isNewOpen} title={t('members.editor.newTitle')} onClose={() => setIsNewOpen(false)}>
        {isNewOpen && (
          <MemberForm
            initial={newMemberForm(todayIso())}
            isNew
            ageGroups={ageGroups}
            cardTypes={cardTypes}
            profile={profile}
            today={todayIso()}
            onSubmit={handleAddMember}
            onCancel={() => setIsNewOpen(false)}
          />
        )}
      </SidePanel>
    </div>
  );
}

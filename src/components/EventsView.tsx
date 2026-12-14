import React, { useState, useMemo, useEffect } from 'react';
import {
  EventItem,
  EventBooking,
  Member,
  StaffMember,
  AssociationProfile,
  GoogleFormFieldConfig,
  CashTransaction,
} from '../types';
import {
  formatEuro,
  calculateEventFinancials,
  parseAmount,
  calculateDiscountedEventPrice,
  mergeSavedDiscountLabels,
} from '../utils/finance';
import { generateReceiptEmailLink } from '../utils/export';
import { INITIAL_ASSOCIATION_PROFILE } from '../data/initialData';
import { generatePreEventBriefings } from '../utils/notifications';
import {
  downloadEmptyExcelTemplate,
  readUploadedSpreadsheetRows,
  normalizePaymentMethod,
} from '../utils/csvExcelImporter';
import {
  createGoogleFormForActivity,
  fetchGoogleFormResponses,
  createAndPopulateSpreadsheet,
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_CATEGORY_FOLDERS,
} from '../services/googleWorkspace';
import { GoogleFormBuilderModal } from './GoogleFormBuilderModal';
import { EventHeader } from '../events/EventHeader';
import { ParticipantsSection } from '../events/ParticipantsSection';
import { EventBriefing } from '../events/EventBriefing';
import { EventSummary } from '../events/EventSummary';
import { EventReport } from '../events/EventReport';
import { readAmount, type CostInput, type StaffPayInput } from '../events/reportForms';
import { EventForm } from '../events/EventForm';
import { BookingForm } from '../events/BookingForm';
import { amountOf, eventFormFrom, eventFromForm, newEventForm, type EventFormValues } from '../events/eventForm';
import { newBookingForm, type BookingFormValues } from '../events/bookingForm';
import { MemberCardForm } from '../events/MemberCardForm';
import { DiscountForm } from '../events/DiscountForm';
import { PaymentCashDialog } from '../events/PaymentCashDialog';
import { HomonymDialog } from '../events/HomonymDialog';
import { bookingFromCard, cardFormFrom, cardTransaction, memberFromCard, type CardFormValues } from '../events/cardForm';
import { bookingWithDiscount, discountFormFrom, voucherAvailable, voucherDelta, type DiscountFormValues } from '../events/discountForm';
import { paymentTransaction, type PaymentCashPrompt } from '../events/paymentCash';
import { SidePanel } from '../ui/SidePanel';
import { useToast } from '../ui/Toast';
import { ParticipantPanel } from '../events/ParticipantPanel';
import { WithdrawBookingDialog } from '../events/WithdrawBookingDialog';
import type { ParticipantHandlers, ParticipantView } from '../events/participantBadges';
import { findBookingMember, linkBookingToMember, participantNeeds, paymentState } from '../events/participants';
import { DESKTOP_QUERY, useMediaQuery } from '../navigation/useMediaQuery';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { formatCurrency, t, tPlural } from '../i18n';
import { todayIso as getTodayIso, formatIsoToDisplay } from '../utils/dates';
import {
  matchMemberForRegistration,
  calculateStaffAnnualSummary,
} from '../utils/staff';

interface EventsViewProps {
  events: EventItem[];
  bookings: EventBooking[];
  members: Member[];
  staff?: StaffMember[];
  transactions?: CashTransaction[];
  profile?: AssociationProfile;
  googleUserEmail: string | null;
  onAddEvent: (ev: Omit<EventItem, 'id'>) => void;
  onUpdateEvent: (ev: EventItem) => void;
  onDeleteEvent: (id: string) => void;
  onAddBooking: (booking: Omit<EventBooking, 'id'>) => EventBooking | void;
  onUpdateBooking: (booking: EventBooking) => void;
  onDeleteBooking: (id: string, alsoDeleteLinkedTransactions?: boolean) => void;
  onAddMember: (member: Omit<Member, 'id'>) => Member;
  onUpdateMember: (member: Member) => void;
  onAddTransaction: (tx: Omit<CashTransaction, 'id'>) => void;
  onUpdateTransaction?: (tx: CashTransaction) => void;
  onDeleteTransaction?: (id: string) => void;
  /** Scollega o elimina un costo / compenso dell'evento con il messaggio Annulla (App). */
  onRemoveEventTransaction?: (id: string, mode: 'unlink' | 'delete') => void;
  onUpdateProfile?: (profile: AssociationProfile) => void;
  onOpenReceiptModalForBooking: (booking: EventBooking, member?: Member) => void;
  /** Comando chiesto dalla ricerca o dalla guida: cambia `seq` a ogni richiesta. */
  openRequest?: { intent: 'new-event' | 'new-booking'; seq: number } | null;
}

export const EventsView: React.FC<EventsViewProps> = ({
  events,
  bookings,
  members,
  staff = [],
  transactions = [],
  profile = INITIAL_ASSOCIATION_PROFILE,
  googleUserEmail,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onAddBooking,
  onUpdateBooking,
  onDeleteBooking,
  onAddMember,
  onUpdateMember,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onRemoveEventTransaction,
  onUpdateProfile,
  onOpenReceiptModalForBooking,
  openRequest = null,
}) => {
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id || '');
  const [isFormBuilderOpen, setIsFormBuilderOpen] = useState(false);
  // Pannelli "Nuovo evento" / "Modifica evento" e "Aggiungi iscritto" (redesign 2b-1e): valori di partenza
  // a ogni apertura; null = pannello chiuso. `seq` rimonta il modulo a ogni apertura.
  const [eventFormTarget, setEventFormTarget] = useState<{ initial: EventFormValues; editing: EventItem | null; seq: number } | null>(null);
  const [bookingFormTarget, setBookingFormTarget] = useState<{ initial: BookingFormValues; seq: number } | null>(null);
  const toast = useToast();
  const [pendingPaymentTxPrompt, setPendingPaymentTxPrompt] = useState<PaymentCashPrompt | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<{ booking: EventBooking; linkedCount: number } | null>(null);
  const [ambiguousBookingDisambiguations, setAmbiguousBookingDisambiguations] = useState<
    { bookingId: string; childName: string; candidates: Member[] }[]
  >([]);
  // Iscrizioni già collegate (o lasciate) nella coda degli omonimi: serve per "1 di N".
  const [homonymsDone, setHomonymsDone] = useState(0);
  const nextHomonym = () => {
    setHomonymsDone((n) => (ambiguousBookingDisambiguations.length > 1 ? n + 1 : 0));
    setAmbiguousBookingDisambiguations((prev) => prev.slice(1));
  };
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);
  const [isSyncingForm, setIsSyncingForm] = useState(false);

  const todayIso = getTodayIso();

  // Pannelli "Tessera di …" e "Quota di …" (redesign 2b-1f): valori di partenza a ogni apertura; null = chiuso.
  const [cardTarget, setCardTarget] = useState<{ booking: EventBooking; member: Member | undefined; initial: CardFormValues; seq: number } | null>(null);
  const [discountTarget, setDiscountTarget] = useState<{ booking: EventBooking; member: Member | undefined; initial: DiscountFormValues; seq: number } | null>(null);

  const savedDiscountLabels = useMemo(
    () => mergeSavedDiscountLabels(profile.savedDiscountLabels),
    [profile.savedDiscountLabels]
  );

  const persistDiscountLabelIfNew = (label?: string) => {
    const trimmed = (label || '').trim();
    if (!trimmed || !onUpdateProfile) return;
    const merged = mergeSavedDiscountLabels(profile.savedDiscountLabels, trimmed);
    if (merged.length !== (profile.savedDiscountLabels || []).length) {
      onUpdateProfile({
        ...profile,
        savedDiscountLabels: merged,
      });
    }
  };


  const currentEvent = events.find((e) => e.id === selectedEventId) || events[0] || null;
  const bookingCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of bookings) counts[b.eventId] = (counts[b.eventId] ?? 0) + 1;
    return counts;
  }, [bookings]);
  const eventBookings = currentEvent
    ? bookings.filter((b) => b.eventId === currentEvent.id)
    : [];

  const economics = currentEvent
    ? calculateEventFinancials(currentEvent, bookings, transactions)
    : {
        totalBookings: 0,
        confirmedCount: 0,
        bookingsCollected: 0,
        extraIncomeTotal: 0,
        totalCollected: 0,
        totalPending: 0,
        benchmarkCost: 0,
        totalSustainedCosts: 0,
        eventExpenseTransactions: [] as CashTransaction[],
        eventStaffTransactions: [] as CashTransaction[],
        totalStaffPaid: 0,
        reserveFund: 0,
        hasCustomReserve: false,
        netToDivide: 0,
        remainingStaffBudget: 0,
        actualAssociationRemainder: 0,
        targetStaff: 1,
        perStaffShare: 0,
      };

  // Unlinked expense transactions from CashFlow that can be linked to this event
  const unlinkedCashExpenses = useMemo(() => {
    if (!currentEvent) return [];
    return transactions.filter(
      (tx) =>
        (tx.expense || 0) > 0 &&
        tx.relatedEventId !== currentEvent.id &&
        tx.category !== 'Staff' &&
        !tx.staffId
    );
  }, [transactions, currentEvent]);

  const handleAddEventCostToCashFlow = (v: CostInput) => {
    if (!currentEvent) return;
    const amt = readAmount(v.amount);
    if (!v.description.trim() || isNaN(amt) || amt <= 0) return;

    onAddTransaction({
      date: v.date || todayIso,
      category: v.category,
      method: v.method,
      income: null,
      expense: amt,
      relatedEventId: currentEvent.id,
      description: `${v.description.trim()} (${currentEvent.name})`,
    });

    setStatusMsg({
      text: `Costo evento "${v.description.trim()}" (-${formatEuro(amt)}) registrato nel Flusso di Cassa e nel report di "${currentEvent.name}".`,
    });
  };

  const handleLinkExistingCashExpenseToEvent = (txId: string) => {
    if (!currentEvent || !txId || !onUpdateTransaction) return;
    const targetTx = transactions.find((t) => t.id === txId);
    if (!targetTx) return;
    onUpdateTransaction({
      ...targetTx,
      relatedEventId: currentEvent.id,
    });
    setStatusMsg({
      text: `Movimento "${targetTx.description}" (-${formatEuro(targetTx.expense || 0)}) associato ai costi dell'evento "${currentEvent.name}".`,
    });
  };

  const handleRegisterIndividualStaffCompensation = (v: StaffPayInput) => {
    if (!currentEvent) return;
    const worker = staff.find((s) => s.id === v.workerId) || staff[0] || null;
    const amt = readAmount(v.amount);
    if (!worker || isNaN(amt) || amt <= 0) return;

    onAddTransaction({
      date: v.date || todayIso,
      category: 'Staff',
      method: v.method,
      staffId: worker.id,
      staffPaymentKind: v.kind,
      relatedEventId: currentEvent.id,
      income: null,
      expense: amt,
      description: `Compenso ${currentEvent.name} - ${worker.name}`,
    });

    setStatusMsg({
      text: `Compenso individuale di ${formatEuro(amt)} per ${worker.name} registrato nelle Spese per lo Staff (Flusso di Cassa) e nel totale ricevuto dal lavoratore!`,
    });
  };

  // Scollega o elimina un costo / compenso: con Annulla se l'App lo offre, altrimenti come oggi.
  const removeEventTransaction = (txId: string, mode: 'unlink' | 'delete') => {
    if (onRemoveEventTransaction) return onRemoveEventTransaction(txId, mode);
    const tx = transactions.find((t) => t.id === txId);
    if (mode === 'unlink' && tx && onUpdateTransaction) onUpdateTransaction({ ...tx, relatedEventId: undefined });
    if (mode === 'delete' && onDeleteTransaction) onDeleteTransaction(txId);
  };

  const currentBriefing = useMemo(() => {
    if (!currentEvent) return null;
    const all = generatePreEventBriefings([currentEvent], bookings, members);
    return all[0];
  }, [currentEvent, bookings, members]);

  // Iscritti (redesign 2b-1b): righe già calcolate per tabella, lista e scheda.
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [openBookingId, setOpenBookingId] = useState<string | null>(null);
  const participantRows = useMemo<ParticipantView[]>(
    () =>
      eventBookings.map((bk) => {
        const member = findBookingMember(bk, members);
        const alert = currentBriefing?.allParticipants.find((a) => a.bookingId === bk.id);
        return {
          booking: bk,
          member,
          needs: participantNeeds(bk, member),
          payment: paymentState(bk),
          cardNeedsAction: Boolean(alert && alert.cardStatus !== 'ok'),
          cardDetails: alert?.cardDetails ?? '',
        };
      }),
    // eventBookings deriva da bookings e dall'evento scelto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, currentEvent?.id, members, currentBriefing],
  );
  const openParticipant = participantRows.find((r) => r.booking.id === openBookingId) ?? null;
  // La scheda si chiude quando l'iscrizione aperta non c'è più (ritirata o evento cambiato).
  useEffect(() => {
    if (openBookingId && !openParticipant) setOpenBookingId(null);
  }, [openBookingId, openParticipant]);

  // Tessera dall'iscrizione (EVE-25): il socio si cerca prima per memberId, poi per nome.
  const openCardPanel = (bk: EventBooking) => {
    const member = findBookingMember(bk, members);
    setCardTarget({ booking: bk, member, initial: cardFormFrom(bk, member, getTodayIso()), seq: Date.now() });
  };

  // Salva insieme anagrafica soci, tessera, iscrizione ed eventuale incasso della tessera.
  const handleSaveCard = (v: CardFormValues) => {
    if (!cardTarget) return;
    const { booking, member } = cardTarget;
    const fields = memberFromCard(v, member, profile);
    let memberId: string;
    if (member) {
      onUpdateMember({ ...fields, id: member.id });
      memberId = member.id;
    } else {
      memberId = onAddMember(fields).id;
    }
    onUpdateBooking(bookingFromCard(booking, v, memberId));
    const tx = cardTransaction(v, booking, memberId);
    if (tx) onAddTransaction(tx);
    toast.show({
      message: member
        ? t('events.cardForm.savedExisting', { name: fields.childName })
        : t('events.cardForm.savedNew', { name: fields.childName, date: fields.expiryDate }),
      tone: 'success',
    });
    setCardTarget(null);
  };

  const openCreateEventModal = () => {
    setEventFormTarget({ initial: newEventForm(profile), editing: null, seq: Date.now() });
  };

  const openEditEventModal = (ev: EventItem) => {
    setEventFormTarget({ initial: eventFormFrom(ev), editing: ev, seq: Date.now() });
  };

  const handleSaveEvent = (v: EventFormValues) => {
    const editing = eventFormTarget?.editing ?? null;
    const fields = eventFromForm(v);
    if (fields.defaultDiscountType !== 'none' && fields.defaultDiscountLabel) {
      persistDiscountLabelIfNew(fields.defaultDiscountLabel);
    }
    if (editing) {
      onUpdateEvent({ ...editing, ...fields });
      toast.show({ message: t('events.eventForm.updated', { name: fields.name }), tone: 'success' });
    } else {
      onAddEvent(fields);
      toast.show({ message: t('events.eventForm.created', { name: fields.name }), tone: 'success' });
    }
    setEventFormTarget(null);
  };

  // Eliminare un evento cancella anche le sue iscrizioni: si chiede conferma (ConfirmDialog in fondo).
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<EventItem | null>(null);
  const handleDeleteCurrentEvent = (ev: EventItem) => setConfirmDeleteEvent(ev);

  const performDeleteEvent = (ev: EventItem) => {
    setConfirmDeleteEvent(null);
    onDeleteEvent(ev.id);
    const remaining = events.filter((item) => item.id !== ev.id);
    setSelectedEventId(remaining[0]?.id || '');
    setStatusMsg({
      text: `Evento "${ev.name}" eliminato dall'elenco.`,
    });
  };

  const handleOpenAddBooking = () => {
    if (!currentEvent) return;
    setBookingFormTarget({ initial: newBookingForm(currentEvent, getTodayIso()), seq: Date.now() });
  };

  // Ricerca e guida "?": "Nuovo evento" apre il modulo evento; "Nuova iscrizione" apre l'iscrizione
  // all'evento scelto, oppure il modulo evento se non ce n'è ancora uno.
  const openRequestSeq = openRequest?.seq ?? 0;
  useEffect(() => {
    if (!openRequest || openRequestSeq === 0) return;
    if (openRequest.intent === 'new-booking' && currentEvent) handleOpenAddBooking();
    else openCreateEventModal();
    // Solo al cambio di richiesta, non a ogni modifica dei dati.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequestSeq]);

  const handleCreateBooking = (v: BookingFormValues) => {
    if (!currentEvent || !v.childName.trim()) return;
    const childName = v.childName.trim();
    const depositAmount = amountOf(v.deposit) || 0;
    const balanceAmount = amountOf(v.balance) || 0;
    const { depositPaid: isDepositPaid, balancePaid: isBalancePaid, discountType: bookingDiscountType } = v;
    const bookingDiscountValue = bookingDiscountType === 'none' ? 0 : amountOf(v.discountValue) || 0;
    const bookingDiscountLabel = v.discountLabel;

    const calc = calculateDiscountedEventPrice({
      basePrice: currentEvent.memberPrice,
      discountType: bookingDiscountType,
      discountValue: bookingDiscountValue,
      voucherUsed: amountOf(v.voucher) || 0,
    });

    if (bookingDiscountType !== 'none' && bookingDiscountLabel.trim()) {
      persistDiscountLabelIfNew(bookingDiscountLabel);
    }

    const totalPrice = depositAmount + balanceAmount;
    let finalMemberId = v.memberId || undefined;

    // Check if member already exists by name if not selected
    if (!finalMemberId) {
      const existingByName = members.find(
        (m) => m.childName.trim().toLowerCase() === childName.toLowerCase()
      );
      if (existingByName) {
        finalMemberId = existingByName.id;
      } else if (v.addToMembers) {
        const nowIso = getTodayIso();
        const createdMember = onAddMember({
          childName,
          birthDate: '',
          birthPlace: '',
          group: '6-11',
          childFiscalCode: '',
          childAddress: '',
          parentName: v.parentName.trim(),
          parentFiscalCode: '',
          parentPhone: v.parentPhone.trim(),
          parentEmail: v.parentEmail.trim(),
          membershipCardNumber: '',
          isPaid: false,
          cardIssueDate: nowIso,
          expiryDate: `${profile.activeYear}-12-31`,
          cardValidityType: 'solare',
          insuranceType: 'Gold',
          photoConsent: true,
          allergies: '',
          notesConditions: v.notes.trim(),
          formSignedAndArchived: false,
          confirmationEmailSent: false,
        });
        finalMemberId = createdMember.id;
      }
    }

    // Deduct voucher from member if used
    if (finalMemberId && calc.voucherApplied > 0) {
      const targetMember = members.find((m) => m.id === finalMemberId);
      if (targetMember && (targetMember.voucherBalance || 0) > 0) {
        onUpdateMember({
          ...targetMember,
          voucherBalance: Math.max(0, (targetMember.voucherBalance || 0) - calc.voucherApplied),
        });
      }
    }

    const createdBooking = onAddBooking({
      eventId: currentEvent.id,
      eventName: currentEvent.name,
      memberId: finalMemberId,
      childName,
      parentName: v.parentName.trim(),
      parentEmail: v.parentEmail.trim(),
      parentPhone: v.parentPhone.trim(),
      confirmed: true,
      depositAmount,
      balanceAmount,
      isDepositPaid,
      isBalancePaid,
      totalPrice,
      basePrice: calc.basePrice,
      discountType: bookingDiscountType,
      discountValue: bookingDiscountValue,
      discountAmount: calc.discountAmount,
      discountLabel: bookingDiscountType !== 'none' ? bookingDiscountLabel.trim() : undefined,
      voucherApplied: calc.voucherApplied > 0 ? calc.voucherApplied : undefined,
      annualCardValid: !v.extraInsurance,
      extraInsurancePaid: v.extraInsurance,
      paymentMethod: v.method,
      notes: v.notes.trim(),
      confirmationEmailSent: v.emailSent,
    });

    if (v.recordCash) {
      const paidNow = (isDepositPaid ? depositAmount : 0) + (isBalancePaid ? balanceAmount : 0);
      if (paidNow > 0) {
        const txDate = v.cashDate || getTodayIso();
        const cashCat =
          currentEvent.category === 'summer_camp'
            ? 'SummerCamp'
            : currentEvent.category === 'selva'
            ? 'Selva'
            : 'Evento';
        onAddTransaction({
          date: txDate,
          category: cashCat,
          income: paidNow,
          expense: null,
          method: v.method,
          memberId: finalMemberId,
          bookingId: createdBooking ? createdBooking.id : undefined,
          relatedEventId: currentEvent.id,
          relatedMemberName: childName,
          description: `${
            isDepositPaid && isBalancePaid
              ? 'Quota completa'
              : isDepositPaid
              ? 'Caparra'
              : 'Saldo'
          } ${currentEvent.name} - ${childName}`,
        });
      }
    }

    setBookingFormTarget(null);
    toast.show({ message: t('events.bookingForm.saved', { name: childName }), tone: 'success' });
  };

  // Quota, sconto e buono di un iscritto (EVE-27).
  const openDiscountPanel = (bk: EventBooking) => {
    const member = findBookingMember(bk, members);
    setDiscountTarget({ booking: bk, member, initial: discountFormFrom(bk, currentEvent), seq: Date.now() });
  };

  const handleSaveDiscount = (v: DiscountFormValues) => {
    if (!discountTarget) return;
    const { booking, member } = discountTarget;
    if (v.discountType !== 'none' && v.discountLabel.trim()) persistDiscountLabelIfNew(v.discountLabel);
    // Il buono usato in più (o in meno) si toglie (o si rende) al credito del socio.
    const delta = voucherDelta(booking, v);
    if (delta !== 0 && member) {
      onUpdateMember({ ...member, voucherBalance: Math.max(0, (member.voucherBalance || 0) - delta) });
    }
    const updated = bookingWithDiscount(booking, v);
    onUpdateBooking(updated);
    toast.show({
      message: t('events.discountForm.saved', { name: booking.childName, amount: formatCurrency(updated.totalPrice) }),
      tone: 'success',
    });
    setDiscountTarget(null);
  };

  const handleImportBookingsExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentEvent) return;
    try {
      const rows = await readUploadedSpreadsheetRows(file);
      const dataRows = rows.slice(1);
      let count = 0;
      for (const r of dataRows) {
        const cName = (r[0] || '').trim();
        if (!cName || cName.toLowerCase().includes('esempio')) continue;
        const pName = (r[1] || '').trim();
        const pEmail = (r[2] || '').trim();
        const pPhone = (r[3] || '').trim();
        const confirmed = (r[4] || 'SI').toUpperCase() !== 'NO';
        const dep = parseAmount(r[5] || '0');
        const depPaid = (r[6] || 'SI').toUpperCase() !== 'NO';
        const bal = parseAmount(r[7] || '0');
        const balPaid = (r[8] || 'NO').toUpperCase() === 'SI';
        const meth = normalizePaymentMethod(r[9] || 'Bonifico');
        const notes = (r[10] || '').trim();

        const cFiscalCode = (r[11] || '').trim();
        const cBirthDate = (r[12] || '').trim();

        const matchRes = matchMemberForRegistration(members, {
          childName: cName,
          childFiscalCode: cFiscalCode,
          birthDate: cBirthDate,
        });
        const matchedMember = matchRes.status === 'unique' ? matchRes.member : undefined;

        const createdBk = onAddBooking({
          eventId: currentEvent.id,
          eventName: currentEvent.name,
          memberId: matchedMember?.id,
          childName: cName,
          parentName: pName || matchedMember?.parentName || '',
          parentEmail: pEmail || matchedMember?.parentEmail || '',
          parentPhone: pPhone || matchedMember?.parentPhone || '',
          confirmed,
          depositAmount: dep,
          balanceAmount: bal,
          isDepositPaid: depPaid,
          isBalancePaid: balPaid,
          totalPrice: dep + bal,
          annualCardValid: !!matchedMember?.isPaid,
          extraInsurancePaid: false,
          paymentMethod: meth,
          notes,
          confirmationEmailSent: false,
        });
        if (matchRes.status === 'ambiguous' && createdBk) {
          setAmbiguousBookingDisambiguations((prev) => [
            ...prev,
            { bookingId: createdBk.id, childName: cName, candidates: matchRes.candidates },
          ]);
        }
        count++;
      }
      setStatusMsg({ text: `Importati ${count} iscritti per "${currentEvent.name}"!` });
    } catch (err: any) {
      setStatusMsg({ text: err?.message || "Errore nell'importazione del file iscritti." });
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateGoogleForm = async (customParams?: {
    title: string;
    description: string;
    fields: GoogleFormFieldConfig[];
  }) => {
    if (!currentEvent) return;
    if (!googleUserEmail) {
      setStatusMsg({
        text: 'Connetti prima il tuo account Google per creare automaticamente il Modulo Google nella cartella "Gestionale ASD / 03_Eventi_e_Iscritti".',
      });
      return;
    }
    const ok = confirm(
      `Vuoi creare automaticamente il Modulo Google personalizzato sul tuo account (in "${DRIVE_ROOT_FOLDER_NAME} / ${DRIVE_CATEGORY_FOLDERS.eventi_iscritti.folderName}") per "${currentEvent.name}"?`
    );
    if (!ok) return;

    setIsSyncingForm(true);
    try {
      const created = await createGoogleFormForActivity({
        title:
          customParams?.title ||
          `Iscrizione ${currentEvent.name} - ${profile.name}`,
        description:
          customParams?.description ||
          `Modulo di prenotazione per ${currentEvent.name} (${formatIsoToDisplay(currentEvent.date)}, ${
            currentEvent.location
          }). Fasce d'età: ${currentEvent.ageGroups || 'Tutte'}. Condizioni: ${
            currentEvent.conditions || '-'
          }. Quota soci: € ${currentEvent.memberPrice} / Non soci: € ${currentEvent.nonMemberPrice}.`,
        formType: 'evento',
        customFields: customParams?.fields,
      });
      onUpdateEvent({
        ...currentEvent,
        googleFormId: created.formId,
        googleFormUrl: created.responderUri,
      });
      setIsFormBuilderOpen(false);
      setStatusMsg({
        text: `Modulo Google personalizzato creato in "${DRIVE_ROOT_FOLDER_NAME} / ${DRIVE_CATEGORY_FOLDERS.eventi_iscritti.folderName}"!`,
        linkUrl: created.responderUri,
        linkLabel: 'Apri Modulo Google',
      });
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Errore nella creazione del Google Form.' });
    } finally {
      setIsSyncingForm(false);
    }
  };

  const handleSaveEventSheetToDrive = async () => {
    if (!currentEvent) return;
    if (!googleUserEmail) {
      setStatusMsg({
        text: 'Connetti il tuo account Google per salvare il foglio iscritti e briefing nella cartella "Gestionale ASD / 03_Eventi_e_Iscritti".',
      });
      return;
    }
    const ok = confirm(
      `Vuoi salvare l'elenco iscritti e la scheda briefing di "${currentEvent.name}" in un foglio Google Sheets dentro "${DRIVE_ROOT_FOLDER_NAME} / ${DRIVE_CATEGORY_FOLDERS.eventi_iscritti.folderName}"?`
    );
    if (!ok) return;

    setIsSyncingForm(true);
    try {
      const rows: (string | number | boolean)[][] = [
        [
          'Evento',
          'Data',
          'Fasce Età',
          'Condizioni',
          'Quota Soci (€)',
          'Quota Non Soci (€)',
        ],
        [
          currentEvent.name,
          currentEvent.date,
          currentEvent.ageGroups || '-',
          currentEvent.conditions || '-',
          currentEvent.memberPrice,
          currentEvent.nonMemberPrice,
        ],
        ['', '', '', '', '', ''],
        [
          'Bimbo/a',
          'Genitore',
          'Email',
          'Telefono',
          'Confermato',
          'Caparra (€)',
          'Caparra Pagata',
          'Saldo (€)',
          'Saldo Pagato',
          'Note / Briefing',
        ],
        ...eventBookings.map((b) => [
          b.childName,
          b.parentName,
          b.parentEmail || '',
          b.parentPhone || '',
          b.confirmed ? 'SI' : 'NO',
          b.depositAmount,
          b.isDepositPaid ? 'SI' : 'NO',
          b.balanceAmount,
          b.isBalancePaid ? 'SI' : 'NO',
          b.notes || '',
        ]),
      ];

      const res = await createAndPopulateSpreadsheet(
        `Evento_${currentEvent.name.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 30)}_${currentEvent.date}`,
        [{ sheetTitle: 'Iscritti_e_Briefing', rows }],
        'eventi_iscritti'
      );

      onUpdateEvent({
        ...currentEvent,
        driveSheetId: res.spreadsheetId,
        driveSheetUrl: res.spreadsheetUrl,
      });

      setStatusMsg({
        text: `Foglio Google dell'evento salvato in "${DRIVE_ROOT_FOLDER_NAME} / ${DRIVE_CATEGORY_FOLDERS.eventi_iscritti.folderName}"!`,
        linkUrl: res.spreadsheetUrl,
        linkLabel: 'Apri Foglio Evento su Drive',
      });
    } catch (err: any) {
      setStatusMsg({ text: err?.message || 'Errore nel salvataggio del foglio evento su Drive.' });
    } finally {
      setIsSyncingForm(false);
    }
  };

  const handleSyncGoogleFormResponses = async () => {
    if (!currentEvent) return;
    const formId =
      currentEvent.googleFormId ||
      prompt("Inserisci l'ID del tuo Google Form da cui importare le risposte:") ||
      '';
    if (!formId.trim()) return;

    setIsSyncingForm(true);
    try {
      const data = await fetchGoogleFormResponses(formId.trim());
      let added = 0;
      const defDep = currentEvent.depositDefault ?? Math.round(currentEvent.memberPrice / 2);
      for (const resp of data.responses) {
        const consumed = new Set<string>(['_responseId', '_submittedAt']);
        const pick = (keywords: string[]): string => {
          for (const [k, v] of Object.entries(resp)) {
            if (consumed.has(k)) continue;
            if (keywords.some((kw) => k.toLowerCase().includes(kw))) {
              consumed.add(k);
              return (v || '').trim();
            }
          }
          return '';
        };

        const cName =
          pick(['nome e cognome bimbo', 'nome bimbo', 'partecipante']) ||
          'Partecipante Modulo';
        const cFiscalCode = pick(['codice fiscale bimbo', 'cf bimbo', 'codice fiscale']);
        const cBirthDate = pick(['data di nascita', 'nascita']);
        const pName = pick(['genitore', 'tutore']);
        const pEmail = pick(['email', 'mail']);
        const pPhone = pick(['telefono', 'cellulare']);

        const extraNotes: string[] = [];
        for (const [k, v] of Object.entries(resp)) {
          if (consumed.has(k)) continue;
          const cleanV = (v || '').trim();
          if (cleanV && cleanV.toLowerCase() !== 'no' && cleanV.toLowerCase() !== 'nessuna') {
            extraNotes.push(`${k}: ${cleanV}`);
          }
        }
        const notes = extraNotes.join(' | ');

        const matchRes = matchMemberForRegistration(members, {
          childName: cName,
          childFiscalCode: cFiscalCode,
          birthDate: cBirthDate,
        });
        const matchedMember = matchRes.status === 'unique' ? matchRes.member : undefined;

        const alreadyExists = eventBookings.some(
          (b) =>
            (matchedMember?.id && b.memberId === matchedMember.id) ||
            b.childName.trim().toLowerCase() === cName.trim().toLowerCase()
        );
        if (!alreadyExists) {
          const createdBk = onAddBooking({
            eventId: currentEvent.id,
            eventName: currentEvent.name,
            memberId: matchedMember?.id,
            childName: cName,
            parentName: pName || matchedMember?.parentName || '',
            parentEmail: pEmail || matchedMember?.parentEmail || '',
            parentPhone: pPhone || matchedMember?.parentPhone || '',
            confirmed: true,
            depositAmount: defDep,
            balanceAmount: Math.max(0, currentEvent.memberPrice - defDep),
            isDepositPaid: false,
            isBalancePaid: false,
            totalPrice: currentEvent.memberPrice,
            annualCardValid: !!matchedMember?.isPaid,
            extraInsurancePaid: false,
            paymentMethod: 'Bonifico',
            notes,
            confirmationEmailSent: false,
          });
          if (matchRes.status === 'ambiguous' && createdBk) {
            setAmbiguousBookingDisambiguations((prev) => [
              ...prev,
              { bookingId: createdBk.id, childName: cName, candidates: matchRes.candidates },
            ]);
          }
          added++;
        }
      }
      setStatusMsg({
        text: `Sincronizzazione Google Form completata: ${added} nuove iscrizioni importate (segnate con "Email da Inviare !").`,
      });
    } catch (err: any) {
      setStatusMsg({
        text: err?.message || 'Errore nella lettura delle risposte da Google Forms.',
      });
    } finally {
      setIsSyncingForm(false);
    }
  };


  // Caparra e saldo: segna pagato e propone la registrazione in cassa (logica di prima, ora in funzioni).
  const toggleDepositPaid = (bk: EventBooking) => {
    const nextPaid = !bk.isDepositPaid;
    onUpdateBooking({ ...bk, isDepositPaid: nextPaid });
    if (nextPaid && bk.depositAmount > 0) {
      setPendingPaymentTxPrompt({
        booking: { ...bk, isDepositPaid: true },
        kind: 'deposit',
        amount: bk.depositAmount,
        method: bk.paymentMethod || 'Bonifico',
        date: getTodayIso(),
      });
    }
  };

  const toggleBalancePaid = (bk: EventBooking) => {
    const nextPaid = !bk.isBalancePaid;
    onUpdateBooking({ ...bk, isBalancePaid: nextPaid });
    if (nextPaid && bk.balanceAmount > 0) {
      setPendingPaymentTxPrompt({
        booking: { ...bk, isBalancePaid: true },
        kind: 'balance',
        amount: bk.balanceAmount,
        method: bk.paymentMethod || 'Bonifico',
        date: getTodayIso(),
      });
    }
  };

  const participantHandlers: ParticipantHandlers = {
    onOpen: (bookingId) => setOpenBookingId(bookingId),
    onToggleConfirmed: (bk) => onUpdateBooking({ ...bk, confirmed: !bk.confirmed }),
    onToggleDeposit: toggleDepositPaid,
    onToggleBalance: toggleBalancePaid,
    onToggleEmail: (bk) => onUpdateBooking({ ...bk, confirmationEmailSent: !bk.confirmationEmailSent }),
    onOpenCard: (bk) => openCardPanel(bk),
    onOpenDiscount: (bk) => openDiscountPanel(bk),
    onReceipt: (bk) => {
      // La finestra della ricevuta è dell'App: la scheda si chiude per non coprirla.
      setOpenBookingId(null);
      onUpdateBooking({ ...bk, confirmationEmailSent: true });
      onOpenReceiptModalForBooking(bk, findBookingMember(bk, members));
    },
    emailHref: (bk) =>
      bk.parentEmail && currentEvent
        ? generateReceiptEmailLink({
            toEmail: bk.parentEmail,
            parentName: bk.parentName,
            childName: bk.childName,
            activityName: currentEvent.name,
            amount: bk.isBalancePaid ? bk.totalPrice : bk.depositAmount,
            type: bk.isBalancePaid ? 'ricevuta' : 'preventivo',
            association: profile,
          })
        : null,
    onSendEmail: (bk) => onUpdateBooking({ ...bk, confirmationEmailSent: true }),
    onWithdraw: (bk) => {
      // Senza movimenti si ritira subito (con Annulla); con movimenti prima si sceglie cosa farne.
      const linkedCount = transactions.filter((tx) => tx.bookingId === bk.id).length;
      if (linkedCount === 0) onDeleteBooking(bk.id, false);
      else setWithdrawTarget({ booking: bk, linkedCount });
    },
  };

  const finishWithdraw = (alsoDeleteLinkedTransactions: boolean) => {
    if (!withdrawTarget) return;
    onDeleteBooking(withdrawTarget.booking.id, alsoDeleteLinkedTransactions);
    setWithdrawTarget(null);
  };

  return (
    <div className="space-y-6">
      <EventHeader
        events={events}
        bookingCounts={bookingCounts}
        currentEvent={currentEvent}
        profile={profile}
        busy={isSyncingForm}
        status={statusMsg}
        onDismissStatus={() => setStatusMsg(null)}
        onSelectEvent={setSelectedEventId}
        onAddBooking={handleOpenAddBooking}
        onNewEvent={openCreateEventModal}
        onEditEvent={() => currentEvent && openEditEventModal(currentEvent)}
        onDeleteEvent={() => currentEvent && handleDeleteCurrentEvent(currentEvent)}
        onDownloadTemplate={() => downloadEmptyExcelTemplate('eventi')}
        onImportFile={handleImportBookingsExcel}
        onSaveSheetToDrive={handleSaveEventSheetToDrive}
        onOpenFormBuilder={() => setIsFormBuilderOpen(true)}
        onSyncFormResponses={handleSyncGoogleFormResponses}
      />

      {!currentEvent ? null : (
        <>
          {/* Briefing di sicurezza (redesign 2b-1c): prima degli iscritti */}
          {currentBriefing && (
            <EventBriefing
              briefing={currentBriefing}
              canOpenCard={(id) => eventBookings.some((b) => b.id === id)}
              onOpenCard={(id) => {
                const bk = eventBookings.find((b) => b.id === id);
                if (bk) openCardPanel(bk);
              }}
            />
          )}
          {/* Iscritti: tabella su computer, lista su telefono, scheda dell'iscritto (redesign 2b-1b) */}
          <ParticipantsSection
            rows={participantRows}
            isDesktop={isDesktop}
            collected={economics.totalCollected}
            pending={economics.totalPending}
            handlers={participantHandlers}
            onAddBooking={handleOpenAddBooking}
          />
          <ParticipantPanel
            row={openParticipant}
            eventName={currentEvent.name}
            handlers={participantHandlers}
            onClose={() => setOpenBookingId(null)}
          />

          {/* Riepilogo economico (redesign 2b-1c): dopo gli iscritti */}
          <EventSummary economics={economics} />

          {/* Report economico (redesign 2b-1d) */}
          <EventReport
            economics={economics}
            unlinkedExpenses={unlinkedCashExpenses}
            canLink={Boolean(onUpdateTransaction)}
            reserve={currentEvent.customReserveFund}
            staff={staff}
            annualTotal={(staffId) => {
              const worker = staff.find((s) => s.id === staffId);
              return worker
                ? calculateStaffAnnualSummary(worker, transactions, profile.activeYear, profile.staffThresholds).totalAsdPaid
                : null;
            }}
            today={todayIso}
            onAddCost={handleAddEventCostToCashFlow}
            onLinkCost={handleLinkExistingCashExpenseToEvent}
            onRemoveTransaction={removeEventTransaction}
            onChangeReserve={(value) => onUpdateEvent({ ...currentEvent, customReserveFund: value })}
            onRegisterStaffPay={handleRegisterIndividualStaffCompensation}
          />
        </>
      )}

      {/* Tessera dall'iscrizione (redesign 2b-1f): pannello laterale */}
      <SidePanel
        open={cardTarget !== null}
        title={t('events.cardForm.title', { name: cardTarget?.booking.childName ?? '' })}
        onClose={() => setCardTarget(null)}
      >
        {cardTarget && (
          <MemberCardForm
            key={cardTarget.seq}
            initial={cardTarget.initial}
            existing={cardTarget.member !== undefined}
            profile={profile}
            onSubmit={handleSaveCard}
            onCancel={() => setCardTarget(null)}
          />
        )}
      </SidePanel>

      {/* Nuovo evento / Modifica evento (redesign 2b-1e): pannello laterale */}
      <SidePanel
        open={eventFormTarget !== null}
        title={t(eventFormTarget?.editing ? 'events.eventForm.titleEdit' : 'events.eventForm.titleNew')}
        onClose={() => setEventFormTarget(null)}
      >
        {eventFormTarget && (
          <EventForm
            key={eventFormTarget.seq}
            initial={eventFormTarget.initial}
            editing={eventFormTarget.editing !== null}
            profile={profile}
            labelsListId="saved-discount-labels-list"
            onSubmit={handleSaveEvent}
            onCancel={() => setEventFormTarget(null)}
          />
        )}
      </SidePanel>

      {/* Datalist diciture sconto salvate per riutilizzo immediato */}
      <datalist id="saved-discount-labels-list">
        {savedDiscountLabels.map((lbl) => (
          <option key={lbl} value={lbl} />
        ))}
      </datalist>

      {/* Aggiungi iscritto (redesign 2b-1e): pannello laterale */}
      <SidePanel
        open={bookingFormTarget !== null && currentEvent !== null}
        title={t('events.bookingForm.title')}
        onClose={() => setBookingFormTarget(null)}
      >
        {bookingFormTarget && currentEvent && (
          <BookingForm
            key={bookingFormTarget.seq}
            event={currentEvent}
            members={members}
            initial={bookingFormTarget.initial}
            labelsListId="saved-discount-labels-list"
            onSubmit={handleCreateBooking}
            onCancel={() => setBookingFormTarget(null)}
          />
        )}
      </SidePanel>

      {/* Quota, sconto e buono di un iscritto (redesign 2b-1f): pannello laterale */}
      <SidePanel
        open={discountTarget !== null}
        title={t('events.discountForm.title', { name: discountTarget?.booking.childName ?? '' })}
        onClose={() => setDiscountTarget(null)}
      >
        {discountTarget && (
          <DiscountForm
            key={discountTarget.seq}
            initial={discountTarget.initial}
            available={voucherAvailable(discountTarget.booking, discountTarget.member)}
            labelsListId="saved-discount-labels-list"
            onSubmit={handleSaveDiscount}
            onCancel={() => setDiscountTarget(null)}
          />
        )}
      </SidePanel>

      {/* Custom Google Form Field Builder Modal for Event */}
      {currentEvent && (
        <GoogleFormBuilderModal
          isOpen={isFormBuilderOpen}
          onClose={() => setIsFormBuilderOpen(false)}
          initialFormType="evento"
          initialTitle={`Iscrizione ${currentEvent.name} - ${profile.name}`}
          initialDescription={`Modulo di prenotazione per ${currentEvent.name} (${formatIsoToDisplay(currentEvent.date)}, ${
            currentEvent.location
          }). Fasce d'età: ${currentEvent.ageGroups || 'Tutte'}. Condizioni: ${
            currentEvent.conditions || '-'
          }. Quota soci: € ${currentEvent.memberPrice} / Non soci: € ${currentEvent.nonMemberPrice}.`}
          profile={profile}
          googleUserEmail={googleUserEmail}
          onSaveStandardFieldsToProfile={(updatedFields) => {
            if (onUpdateProfile) {
              onUpdateProfile({ ...profile, formStandardFields: updatedFields });
            }
          }}
          onConfirmGenerateForm={async (params) => {
            await handleGenerateGoogleForm(params);
          }}
          isGenerating={isSyncingForm}
        />
      )}

      {/* Caparra o saldo segnati pagati: registrarli anche in cassa? (redesign 2b-1f) */}
      <PaymentCashDialog
        prompt={currentEvent ? pendingPaymentTxPrompt : null}
        eventName={currentEvent?.name ?? ''}
        onChange={setPendingPaymentTxPrompt}
        onSkip={() => setPendingPaymentTxPrompt(null)}
        onRecord={() => {
          if (!pendingPaymentTxPrompt || !currentEvent) return;
          onAddTransaction(paymentTransaction(currentEvent, pendingPaymentTxPrompt));
          toast.show({ message: t('events.cashPrompt.saved', { amount: formatCurrency(pendingPaymentTxPrompt.amount) }), tone: 'success' });
          setPendingPaymentTxPrompt(null);
        }}
      />

      {/* Ritiro di un'iscrizione con movimenti collegati: scelta sui movimenti (redesign 2b-1b) */}
      <WithdrawBookingDialog
        open={withdrawTarget !== null}
        childName={withdrawTarget?.booking.childName ?? ''}
        linkedCount={withdrawTarget?.linkedCount ?? 0}
        onKeepTransactions={() => finishWithdraw(false)}
        onDeleteTransactions={() => finishWithdraw(true)}
        onCancel={() => setWithdrawTarget(null)}
      />

      {/* Omonimi in anagrafica dopo un'importazione (redesign 2b-1f): a quale socio collegare l'iscrizione? */}
      {/* key: ogni iscrizione della coda rimonta la finestra, così si riapre anche dopo un Esc sulla precedente. */}
      <HomonymDialog
        key={ambiguousBookingDisambiguations[0]?.bookingId ?? 'none'}
        item={ambiguousBookingDisambiguations[0] ?? null}
        position={homonymsDone + 1}
        total={homonymsDone + ambiguousBookingDisambiguations.length}
        onLink={(cand) => {
          const targetBk = bookings.find((b) => b.id === ambiguousBookingDisambiguations[0]?.bookingId);
          if (targetBk) onUpdateBooking(linkBookingToMember(targetBk, cand));
          nextHomonym();
        }}
        onSkip={nextHomonym}
      />
      <ConfirmDialog
        open={confirmDeleteEvent !== null}
        tone="danger"
        title={t('events.deleteEvent.title', { name: confirmDeleteEvent?.name ?? '' })}
        description={
          confirmDeleteEvent && (bookingCounts[confirmDeleteEvent.id] ?? 0) > 0
            ? tPlural('events.deleteEvent.bookings', bookingCounts[confirmDeleteEvent.id])
            : undefined
        }
        confirmLabel={t('events.deleteEvent.confirm')}
        onConfirm={() => confirmDeleteEvent && performDeleteEvent(confirmDeleteEvent)}
        onCancel={() => setConfirmDeleteEvent(null)}
      />
    </div>
  );
};

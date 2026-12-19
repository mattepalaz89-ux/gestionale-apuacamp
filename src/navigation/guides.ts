import type { MessageKey } from '../i18n';
import type { AppIntent, SectionId } from './sections';

/** Una riga della guida "Cosa puoi fare qui" (spec §12); con `intent` la riga apre il comando. */
export interface GuideItem {
  textKey: MessageKey;
  intent?: AppIntent;
}

/** Guida di ogni pagina, al massimo 5 righe (spec §12); la usano il pannello «?» e la guida completa. */
export const PAGE_GUIDES: Record<SectionId, readonly GuideItem[]> = {
  oggi: [
    { textKey: 'today.guide.overview' },
    { textKey: 'today.guide.resolve' },
    { textKey: 'today.guide.archive', intent: 'open-resolved-alerts' },
    { textKey: 'today.guide.events' },
    { textKey: 'today.guide.deadlines' },
  ],
  andamento: [
    { textKey: 'trend.guide.overview' },
    { textKey: 'trend.guide.monthly' },
    { textKey: 'trend.guide.people' },
    { textKey: 'trend.guide.export', intent: 'export-accounting' },
    { textKey: 'trend.guide.deadlines' },
  ],
  soci: [
    { textKey: 'members.guide.add', intent: 'new-member' },
    { textKey: 'members.guide.open' },
    { textKey: 'members.guide.row' },
    { textKey: 'members.guide.form', intent: 'open-members-form' },
    { textKey: 'members.guide.importExport' },
  ],
  eventi: [
    { textKey: 'events.guide.addBooking', intent: 'new-booking' },
    { textKey: 'events.guide.newEvent', intent: 'new-event' },
    { textKey: 'events.guide.openParticipant' },
    { textKey: 'events.guide.payments' },
    { textKey: 'events.guide.import' },
  ],
  tessere: [
    { textKey: 'cards.guide.newCard' },
    { textKey: 'cards.guide.toRenew', intent: 'cards-to-renew' },
    { textKey: 'cards.guide.row' },
    { textKey: 'cards.guide.more' },
  ],
  ricevute: [
    { textKey: 'receipts.guide.newReceipt', intent: 'new-receipt' },
    { textKey: 'receipts.guide.where' },
    { textKey: 'receipts.guide.row' },
    { textKey: 'receipts.guide.more' },
    { textKey: 'receipts.guide.paper', intent: 'open-paper-receipts' },
  ],
  buoni: [
    { textKey: 'vouchers.guide.new', intent: 'new-gift-voucher' },
    { textKey: 'vouchers.guide.pending' },
    { textKey: 'vouchers.guide.use' },
    { textKey: 'vouchers.guide.manual' },
    { textKey: 'vouchers.guide.image', intent: 'open-voucher-designer' },
  ],
  staff: [
    { textKey: 'staff.guide.pay', intent: 'new-staff-payment' },
    { textKey: 'staff.guide.member', intent: 'new-staff-member' },
    { textKey: 'staff.guide.cards' },
    { textKey: 'staff.guide.quietanza' },
    { textKey: 'staff.guide.law', intent: 'staff-thresholds' },
  ],
  assemblee: [
    { textKey: 'governance.guide.assembly', intent: 'new-assembly' },
    { textKey: 'governance.guide.role', intent: 'new-role' },
    { textKey: 'governance.guide.minutes' },
    { textKey: 'governance.guide.status' },
    { textKey: 'governance.guide.docs' },
  ],
  bandi: [
    { textKey: 'grants.guide.new', intent: 'new-grant' },
    { textKey: 'grants.guide.open' },
    { textKey: 'grants.guide.docs' },
    { textKey: 'grants.guide.drive' },
    { textKey: 'grants.guide.undo' },
  ],
  gadget: [
    { textKey: 'gadgets.guide.order', intent: 'new-gadget-order' },
    { textKey: 'gadgets.guide.rows' },
    { textKey: 'gadgets.guide.receipt' },
    { textKey: 'gadgets.guide.catalog' },
    { textKey: 'gadgets.guide.undo' },
  ],
  'dati-associazione': [
    { textKey: 'settings.guide.wizard', intent: 'open-setup-wizard' },
    { textKey: 'settings.guide.save' },
    { textKey: 'settings.guide.year', intent: 'open-year-picker' },
    { textKey: 'settings.guide.links' },
  ],
  'drive-backup': [
    { textKey: 'settings.driveGuide.drive' },
    { textKey: 'settings.driveGuide.points' },
    { textKey: 'settings.driveGuide.restore' },
    { textKey: 'settings.driveGuide.computer' },
    { textKey: 'settings.driveGuide.folders' },
  ],
  'anno-archivio': [
    { textKey: 'settings.yearGuide.close', intent: 'close-year' },
    { textKey: 'settings.yearGuide.change', intent: 'open-year-picker' },
    { textKey: 'settings.yearGuide.archives' },
    { textKey: 'settings.yearGuide.light' },
    { textKey: 'settings.yearGuide.privacy' },
  ],
  'importa-esporta': [
    { textKey: 'settings.importExportGuide.export' },
    { textKey: 'settings.importExportGuide.templates' },
    { textKey: 'settings.importExportGuide.restore' },
    { textKey: 'settings.importExportGuide.sheets' },
  ],
  'ricevute-email': [
    { textKey: 'settings.receiptsGuide.layout' },
    { textKey: 'settings.receiptsGuide.texts', intent: 'open-receipt-texts' },
    { textKey: 'settings.receiptsGuide.stamp', intent: 'open-receipt-stamp' },
    { textKey: 'settings.receiptsGuide.email', intent: 'open-receipt-email' },
    { textKey: 'settings.receiptsGuide.discounts', intent: 'open-receipt-discounts' },
  ],
  scadenze: [
    { textKey: 'deadlines.guide.add', intent: 'new-deadline' },
    { textKey: 'deadlines.guide.done' },
    { textKey: 'deadlines.guide.edit' },
    { textKey: 'deadlines.guide.go' },
    { textKey: 'deadlines.guide.timeline' },
  ],
  azzera: [
    { textKey: 'settings.resetGuide.what' },
    { textKey: 'settings.resetGuide.backup' },
    { textKey: 'settings.resetGuide.restore' },
  ],
  cassa: [
    { textKey: 'cash.guide.addIncome', intent: 'new-transaction' },
    { textKey: 'cash.guide.addExpense', intent: 'new-expense' },
    { textKey: 'cash.guide.receipt' },
    { textKey: 'cash.guide.importExport' },
    { textKey: 'cash.guide.duplicates' },
  ],
};

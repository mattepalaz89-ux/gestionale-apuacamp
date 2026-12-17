// Pacchetto D-7 — regole della finestra Tessera digitale (inventario §6 TDG-01, TDG-05).
// Spostate dalla vecchia DigitalMemberCardModal senza cambiare i testi né i collegamenti.
import type { AssociationProfile, Member } from '../types';
import { formatIsoToDisplay } from '../utils/dates';

type CardAsd = Pick<AssociationProfile, 'name' | 'affiliation' | 'activeYear'>;
export interface CardShareData {
  cardNumber: string;
  insurance: string;
  expiry: string;
}

export function cardShareText(member: Member, asd: CardAsd, card: CardShareData): string {
  return (
    `Gentile ${member.parentName || member.childName},\n\n` +
    `ti inviamo i dati ufficiali della Tessera Associativa Digitale ${asd.activeYear} presso ${asd.name} (${asd.affiliation}):\n\n` +
    `• Socio Tesserato: ${member.childName}\n` +
    `• Numero Tessera: ${card.cardNumber}\n` +
    `• Copertura Assicurativa: ${card.insurance}\n` +
    `• Validità / Scadenza: ${formatIsoToDisplay(card.expiry)}\n\n` +
    `In allegato trovi il documento della Tessera Digitale.\n` +
    `Un cordiale saluto,\n${asd.name}`
  );
}

export function cardMailtoHref(member: Member, asd: CardAsd, card: CardShareData): string {
  const subject = encodeURIComponent(
    `Tessera Associativa Digitale ${asd.activeYear} - ${member.childName} (${asd.name})`,
  );
  return `mailto:${encodeURIComponent(member.parentEmail || '')}?subject=${subject}&body=${encodeURIComponent(
    cardShareText(member, asd, card),
  )}`;
}

export function cardWhatsappHref(member: Member, asd: CardAsd, card: CardShareData): string {
  const digits = (member.parentPhone || '').replace(/[^0-9]/g, '');
  const phone = digits ? (digits.startsWith('39') ? digits : `39${digits}`) : '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(cardShareText(member, asd, card))}`;
}

/** Dove si è cliccato sulla tessera, in percentuale, senza uscire dai bordi. */
export function clickPercent(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  return {
    x: Math.max(2, Math.min(96, Math.round(((clientX - rect.left) / rect.width) * 100))),
    y: Math.max(4, Math.min(94, Math.round(((clientY - rect.top) / rect.height) * 100))),
  };
}

/** Socio d'esempio per vedere la tessera quando l'anagrafica è vuota (non si salva mai). */
export function sampleCardMember(year: number): Member {
  return {
    id: 'sample-member',
    childName: 'Marco Rossi',
    birthDate: '2016-05-14',
    birthPlace: 'Massa',
    group: '6-11',
    childFiscalCode: 'RSSMRC16E14F023K',
    childAddress: 'Via Apuana 18, Massa (MS)',
    parentName: 'Laura Bianchi',
    parentFiscalCode: 'BNCLRA84M45F023W',
    parentPhone: '3331234567',
    parentEmail: 'laura.bianchi@example.it',
    membershipCardNumber: `USACLI-${year}-042`,
    isPaid: true,
    cardIssueDate: `${year}-01-10`,
    expiryDate: `31/12/${year}`,
    cardValidityType: 'solare',
    insuranceType: 'Gold',
    photoConsent: true,
    allergies: '',
    notesConditions: '',
    formSignedAndArchived: true,
  };
}

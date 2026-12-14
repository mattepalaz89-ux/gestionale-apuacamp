// "Modulo da firmare" (redesign 2b-6b, SOC-19): regole del pannello, le stesse della finestra di prima.
import type { AssociationProfile, Member } from '../types';
import type { MessageKey } from '../i18n';
import {
  resolveDynamicTextPlaceholders,
  resolveEmailTemplates,
  type ReceiptPlaceholderContext,
} from '../utils/formAndReceiptTemplates';
import { isMemberFormEmailSent } from '../utils/finance';

export interface ConsentEmailDraft {
  to: string;
  subject: string;
  body: string;
  subjectTemplate: string;
  bodyTemplate: string;
}

/** Nome del PDF allegato e scaricato: "Riepilogo_Dati_e_Consensi_<nome>_<anno>.pdf". */
export function consentAttachmentName(member: Member, year: number): string {
  return `Riepilogo_Dati_e_Consensi_${member.childName.replace(/\s+/g, '_')}_${year}.pdf`;
}

/** Valori delle variabili {{...}} del modello email (con le stesse diciture di riserva di prima). */
export function consentPlaceholders(
  member: Member,
  profile: AssociationProfile,
  docDate: string,
): ReceiptPlaceholderContext {
  return {
    socio: member.childName || 'Socio Tesserato',
    genitore: member.parentName || 'Genitore / Tutore',
    cf_genitore: member.parentFiscalCode || 'Registrato agli atti',
    cf_socio: member.childFiscalCode || 'Registrato agli atti',
    indirizzo_socio: member.childAddress || '-',
    tessera: member.membershipCardNumber || 'In assegnazione',
    scadenza_tessera: member.expiryDate || `31/12/${profile.activeYear}`,
    assicurazione: member.insuranceType || 'Gold',
    attivita: `Tesseramento Annuale ${profile.activeYear}`,
    importo: '€ 0,00',
    data: docDate,
    anno: profile.activeYear,
    asd_nome: profile.name,
    asd_cf: profile.fiscalCode,
    asd_iban: profile.iban,
    asd_affiliazione: profile.affiliation,
    presidente: profile.president,
  };
}

/** Email da proporre: destinatario il genitore, testi dal modello dell'associazione già compilati. */
export function consentEmailDraft(member: Member, profile: AssociationProfile, docDate: string): ConsentEmailDraft {
  const tpl = resolveEmailTemplates(profile).modulo_iscrizione_da_firmare;
  const ctx = consentPlaceholders(member, profile, docDate);
  return {
    to: member.parentEmail || '',
    subject: resolveDynamicTextPlaceholders(tpl.subjectTemplate, ctx),
    body: resolveDynamicTextPlaceholders(tpl.bodyTemplate, ctx),
    subjectTemplate: tpl.subjectTemplate,
    bodyTemplate: tpl.bodyTemplate,
  };
}

/** Stessa regola di prima: non vuota e con la @. */
export function validateConsentEmail(to: string): MessageKey | null {
  const value = to.trim();
  return value && value.includes('@') ? null : 'members.consent.errors.email';
}

/** Modello del modulo salvato per tutti i soci; gli altri modelli restano com'erano. */
export function withConsentTemplate(profile: AssociationProfile, subject: string, body: string): AssociationProfile {
  const templates = resolveEmailTemplates(profile);
  return {
    ...profile,
    emailTemplates: {
      ...templates,
      modulo_iscrizione_da_firmare: {
        ...templates.modulo_iscrizione_da_firmare,
        subjectTemplate: subject,
        bodyTemplate: body,
      },
    },
  };
}

export const isFormEmailSent = (member: Member): boolean => isMemberFormEmailSent(member);

/** "Email per la firma inviata": la data resta quella già salvata, altrimenti oggi; si toglie se non è più inviata. */
export function withFormEmailSent(member: Member, sent: boolean, today: string): Member {
  return {
    ...member,
    signedFormEmailSent: sent,
    signedFormSentAt: sent ? member.signedFormSentAt || today : undefined,
  };
}

export function withFormSigned(member: Member, signed: boolean): Member {
  return { ...member, formSignedAndArchived: signed };
}

/** Dopo l'invio con Gmail: email del genitore aggiornata, inviata oggi. */
export function afterConsentEmailSent(member: Member, to: string, today: string): Member {
  return {
    ...member,
    parentEmail: to.trim() || member.parentEmail,
    signedFormEmailSent: true,
    signedFormSentAt: today,
  };
}

import type { AssociationProfile } from '../types';

/**
 * Nome breve dell'ente di affiliazione ricavato da `profile.affiliation`
 * (es. "Affiliata CSEN" → "CSEN", "US ACLI (Ente di Promozione …)" → "US ACLI").
 * Restituisce '' se l'associazione non è affiliata o il campo è vuoto.
 * MAI scrivere nel codice il nome di un ente specifico: ogni associazione ha il suo.
 */
export function affiliationBodyName(profile?: Pick<AssociationProfile, 'affiliation'> | null): string {
  const raw = (profile?.affiliation || '').trim();
  if (!raw) return '';
  if (/non\s+affiliat/i.test(raw)) return '';
  const body = raw
    .replace(/^affiliat[ao]\s+(a\s+)?/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '') // toglie la spiegazione tra parentesi finale
    .trim();
  // Testo predefinito generico (nessun ente scelto)
  if (/^ente di promozione sportiva riconosciut/i.test(body)) return '';
  return body;
}

/** Sottotitolo della voce "tessera" nelle ricevute. */
export function membershipReceiptSubtitle(
  profile?: Pick<AssociationProfile, 'affiliation'> | null,
  annual = false
): string {
  const base = annual ? 'Iscrizione annuale libro soci' : 'Iscrizione libro soci';
  const body = affiliationBodyName(profile);
  return body ? `${base} e copertura assicurativa ${body}` : base;
}

/** Testo salvato come numero tessera quando il numero non è ancora stato assegnato dall'ente. */
export function pendingCardNumberLabel(profile?: Pick<AssociationProfile, 'affiliation'> | null): string {
  const body = affiliationBodyName(profile);
  return body ? `In emissione ${body}` : 'In emissione';
}

/**
 * Prezzo della tessera configurato dall'associazione (`profile.cardTypes[].defaultPrice`).
 * Restituisce 0 se il tipo di tessera non ha un prezzo: l'importo va inserito a mano,
 * mai proposto un prezzo scritto nel codice.
 */
export function membershipCardPrice(
  profile: Pick<AssociationProfile, 'cardTypes'> | null | undefined,
  cardTypeId?: string
): number {
  if (!cardTypeId) return 0;
  const found = (profile?.cardTypes || []).find((c) => c && c.id === cardTypeId);
  const price = found?.defaultPrice;
  return typeof price === 'number' && Number.isFinite(price) && price >= 0 ? price : 0;
}

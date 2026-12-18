// Id del Modulo Google scritto a mano (redesign D-9): va bene anche l'indirizzo del modulo aperto in modifica,
// come in Soci (https://docs.google.com/forms/d/<id>/edit).
export function formIdFromInput(input: string): string {
  const text = input.trim();
  const match = text.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : text;
}

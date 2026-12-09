/**
 * Valori predefiniti dell'assemblea ordinaria di approvazione del rendiconto.
 * L'esercizio N si approva entro il 30/04 dell'anno N+1 (data proposta: 15/04).
 * Usati sia dalla chiusura dell'anno (`archiveFiscalYearState`) sia dal modulo "Nuova assemblea".
 */
export function approvalAssemblyTitle(fiscalYear: number): string {
  return `Assemblea Ordinaria Soci - Approvazione Rendiconto Economico-Finanziario ${fiscalYear}`;
}

export function approvalAssemblyDates(fiscalYear: number): {
  scheduledDate: string;
  approvalDeadline: string;
} {
  return {
    scheduledDate: `${fiscalYear + 1}-04-15`,
    approvalDeadline: `${fiscalYear + 1}-04-30`,
  };
}

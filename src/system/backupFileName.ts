// Nome del file di copia scaricato dalle finestre di sistema (uscita con modifiche non salvate, copia non riuscita).

/** «Backup_<nome>_<anno>_<data>.json»; il nome tiene solo lettere, cifre, «_» e «-» («ASD» se vuoto). */
export function backupFileName(profileName: string, year: number, kind: 'backup' | 'emergency', today: string): string {
  const slug =
    profileName
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'ASD';
  return `${kind === 'emergency' ? 'Backup_Emergenza' : 'Backup'}_${slug}_${year}_${today}.json`;
}

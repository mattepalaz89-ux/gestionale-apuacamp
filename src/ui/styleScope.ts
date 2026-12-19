import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Quali file controlla src/ui/styleGuard.test.ts (redesign D-9): tutti i .ts e .tsx di src/,
 * tranne i test e i file qui sotto, ognuno con il suo motivo. Usato solo dai test.
 * Un file nuovo è controllato da solo: aggiungerlo qui solo se disegna un documento o un marchio.
 */
export const STYLE_EXCLUDED_FILES: Readonly<Record<string, string>> = {
  'src/settings/ReceiptPreview.tsx': 'anteprima della ricevuta: imita il foglio stampato, chiaro in tutti e due i temi',
  'src/receipts/ReceiptDocument.tsx': 'documento stampabile della ricevuta: imita il PDF, chiaro in tutti e due i temi',
  'src/cards/DigitalCardPreview.tsx': 'disegno della tessera digitale: colori dei temi della tessera stampata',
  'src/components/GoogleSignInButton.tsx': 'pulsante ufficiale «Accedi con Google»: colori del logo Google',
  'src/utils/digitalCard.ts': 'disegna la tessera in PDF e PNG (colori su canvas)',
  'src/utils/formAndReceiptTemplates.ts': 'disegna ricevute, moduli e timbri in PDF (colori su canvas)',
  'src/staff/quietanza.ts': 'disegna la quietanza dei compensi in PDF (colori su canvas)',
  'src/utils/migrations.ts': 'colori predefiniti dei tipi di tessera, salvati nei dati',
  'src/vouchers/voucherImage.ts': 'disegna il buono regalo in PNG e PDF (colori su canvas)',
  'src/vouchers/voucherTemplate.ts': 'colori predefiniti dell’immagine del buono regalo, salvati nei dati',
  'src/ui/styleRules.ts': 'definisce le regole stesse, con i simboli vietati',
};

function walk(dir: string, root: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
}

/** File controllati, relativi alla radice del progetto, in ordine alfabetico. */
export function styleCheckedFiles(root: string): string[] {
  const out: string[] = [];
  walk(path.join(root, 'src'), root, out);
  return out.filter((f) => !(f in STYLE_EXCLUDED_FILES)).sort();
}

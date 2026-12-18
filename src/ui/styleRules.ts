/**
 * Regole del nuovo stile, controllate dal test src/ui/styleGuard.test.ts sui file
 * scelti da styleScope.ts (tutta l'interfaccia). Usato solo dai test: nessun file dell'app lo importa.
 */
export type StyleRule =
  | 'palette-color'
  | 'hex-color'
  | 'arbitrary-size'
  | 'text-glyph'
  | 'heavy-weight'
  | 'fixed-color'
  | 'browser-dialog'
  | 'off-scale-spacing'
  | 'raw-lucide';

export interface StyleViolation {
  rule: StyleRule;
  line: number;
  match: string;
}

const PALETTE =
  /(?<![\w-])(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|decoration|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const ARBITRARY = /[\w-]+-\[[^\]\s]*\]?/g;
const GLYPH = /[✕✓★☆×▾▴→←✔✗]/g;
const HEAVY = /(?<![\w-])font-(?:bold|extrabold|black)\b/g;
// Finestre del browser (alert, confirm, prompt): si usano Dialog, ConfirmDialog o «Annulla» (D-9).
const BROWSER_DIALOG = /(?<![\w.$])(?:window\.)?(?:alert|confirm|prompt)\s*\(/g;
// Bianco e nero fissi: nel tema scuro (D-9) resterebbero uguali; usare i token.
const FIXED =
  /(?<![\w-])(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|decoration|shadow)-(?:white|black)(?![\w-])/g;
// Passi ammessi: 0, 4, 8, 12, 16, 24, 32, 48, 64 px.
const SPACING_STEPS = new Set(['0', '1', '2', '3', '4', '6', '8', '12', '16']);
const SPACING =
  /(?<=^|[\s"'`:!{(])-?(?:gap-x|gap-y|space-x|space-y|inset|top|right|bottom|left|px|py|pt|pr|pb|pl|ps|pe|mx|my|mt|mr|mb|ml|ms|me|gap|p|m)-(\d+(?:\.\d+)?)(?![\w.])/g;

/** Sostituisce i commenti con spazi, lasciando intatti stringhe, a capo e posizioni. */
function stripComments(source: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (quote) {
      out += c;
      if (c === '\\' && i + 1 < source.length) {
        out += next;
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      quote = c;
      out += c;
      i++;
      continue;
    }
    if (c === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? source.length : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/** Nomi locali importati da 'lucide-react' (anche con alias e su più righe). */
function lucideImports(source: string): string[] {
  const names: string[] = [];
  for (const m of source.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[A-Z]\w*$/.test(name)) names.push(name);
    }
  }
  return names;
}

export function findStyleViolations(source: string): StyleViolation[] {
  const code = stripComments(source);
  const lucide = lucideImports(code);
  const rawLucide = lucide.length ? new RegExp(`<(?:${lucide.join('|')})(?=[\\s/>])`, 'g') : null;
  const found: StyleViolation[] = [];

  code.split('\n').forEach((text, index) => {
    const line = index + 1;
    const add = (rule: StyleRule, re: RegExp, keep: (m: RegExpMatchArray) => boolean = () => true) => {
      for (const m of text.matchAll(re)) if (keep(m)) found.push({ rule, line, match: m[0] });
    };
    add('palette-color', PALETTE);
    add('hex-color', HEX);
    add('arbitrary-size', ARBITRARY);
    add('text-glyph', GLYPH);
    add('heavy-weight', HEAVY);
    add('fixed-color', FIXED);
    add('browser-dialog', BROWSER_DIALOG);
    add('off-scale-spacing', SPACING, (m) => !SPACING_STEPS.has(m[1]));
    if (rawLucide) add('raw-lucide', rawLucide);
  });
  return found;
}

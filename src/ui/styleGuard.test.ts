import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { findStyleViolations, type StyleRule } from './styleRules';
import { CONVERTED_FILES } from './convertedFiles';

// Redesign tappa 1a — Nei file già convertiti al nuovo stile non possono tornare
// colori della tavolozza, misure arbitrarie, simboli usati come icone, grassetti pesanti,
// spaziature fuori scala o icone Lucide usate senza il componente Icon.

function rulesOf(source: string): StyleRule[] {
  return findStyleViolations(source).map((v) => v.rule);
}

describe('findStyleViolations — esempi vietati', () => {
  const cases: [string, string, StyleRule][] = [
    ['colore della tavolozza', 'className="bg-emerald-700"', 'palette-color'],
    ['colore esadecimale', "color: '#047857'", 'hex-color'],
    ['misura arbitraria del testo', 'text-[11px]', 'arbitrary-size'],
    ['misura arbitraria', 'w-[37px]', 'arbitrary-size'],
    ['simbolo come icona', '<span>✕</span>', 'text-glyph'],
    ['grassetto pesante', 'font-bold', 'heavy-weight'],
    ['padding fuori scala', 'p-5', 'off-scale-spacing'],
    ['gap fuori scala', 'gap-10', 'off-scale-spacing'],
    ['margine fuori scala con variante', 'sm:mt-7', 'off-scale-spacing'],
    ['margine negativo fuori scala', 'className="-mt-5"', 'off-scale-spacing'],
    ['mezzo passo', 'py-0.5', 'off-scale-spacing'],
    ['icona Lucide senza Icon', "import { Check } from 'lucide-react'; const a = <Check />", 'raw-lucide'],
  ];
  for (const [name, source, rule] of cases) {
    it(`${name}: ${source} → ${rule}`, () => {
      assert.ok(rulesOf(source).includes(rule), `atteso ${rule}, trovato ${JSON.stringify(findStyleViolations(source))}`);
    });
  }

  it('riporta la riga giusta', () => {
    const source = ['const a = 1;', '', 'const b = "bg-red-500";'].join('\n');
    const [v] = findStyleViolations(source);
    assert.deepEqual(v, { rule: 'palette-color', line: 3, match: 'bg-red-500' });
  });

  it('icona Lucide importata su più righe e con alias', () => {
    const source = "import {\n  Check,\n  X as Close,\n} from 'lucide-react';\nconst a = <Close size={4} />;";
    const v = findStyleViolations(source).find((x) => x.rule === 'raw-lucide');
    assert.ok(v);
    assert.equal(v.line, 5);
  });
});

describe('findStyleViolations — esempi ammessi', () => {
  const allowed = [
    'className="bg-primary text-on-primary rounded-control p-4 gap-2 sm:px-6 font-semibold"',
    "import { Check } from 'lucide-react'; <Icon icon={Check} />",
    '// bg-emerald-700 nel commento',
    '/* text-[11px] ✕\n font-bold */',
    'const url = "https://example.com/p-5"; // commento',
    'const item5 = items.length - 5; const top = 3;',
    'className="mt-12 px-16 space-y-8 -mx-2 inset-0 top-px"',
  ];
  for (const source of allowed) {
    it(`nessuna violazione: ${source.replace(/\n/g, ' ')}`, () => {
      assert.deepEqual(findStyleViolations(source), []);
    });
  }
});

describe('file convertiti al nuovo stile', () => {
  it('ogni file in CONVERTED_FILES esiste e non ha violazioni', () => {
    assert.ok(CONVERTED_FILES.includes('src/ui/Icon.tsx'));
    const problems: string[] = [];
    for (const file of CONVERTED_FILES) {
      const full = path.join(process.cwd(), file);
      assert.ok(fs.existsSync(full), `${file} non esiste`);
      for (const v of findStyleViolations(fs.readFileSync(full, 'utf8'))) {
        problems.push(`${file}:${v.line} ${v.rule} "${v.match}"`);
      }
    }
    assert.deepEqual(problems, []);
  });
});

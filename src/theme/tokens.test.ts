import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Redesign tappa 1a — I colori del nuovo aspetto stanno in un solo file
// (src/theme/tokens.css) e rispettano i contrasti minimi (WCAG 2.1 AA).

const ROOT = process.cwd();
const tokensCss = fs.readFileSync(path.join(ROOT, 'src/theme/tokens.css'), 'utf8');

function block(css: string, opener: RegExp): string {
  const m = opener.exec(css);
  assert.ok(m, `blocco ${opener} non trovato`);
  const start = css.indexOf('{', m.index) + 1;
  let depth = 1;
  let i = start;
  for (; i < css.length && depth > 0; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
  }
  return css.slice(start, i - 1);
}

const rootBlock = block(tokensCss, /:root\s*\{/);
const themeBlock = block(tokensCss, /@theme\s+inline\s*\{/);

const app: Record<string, string> = {};
for (const m of rootBlock.matchAll(/--app-([a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
  app[m[1]] = m[2];
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function check(pairs: [string, string][], min: number) {
  for (const [fg, bg] of pairs) {
    assert.ok(app[fg], `--app-${fg} mancante`);
    assert.ok(app[bg], `--app-${bg} mancante`);
    const ratio = contrast(app[fg], app[bg]);
    assert.ok(ratio >= min, `${fg} su ${bg}: ${ratio.toFixed(2)} < ${min}`);
  }
}

describe('token del tema', () => {
  it('ogni coppia testo/sfondo ha contrasto ≥ 4.5', () => {
    check(
      [
        ['foreground', 'canvas'],
        ['foreground', 'surface'],
        ['muted-foreground', 'surface'],
        ['muted-foreground', 'surface-muted'],
        ['primary', 'surface'],
        ['on-primary', 'primary'],
        ['on-primary', 'primary-hover'],
        ['danger', 'surface'],
        ['on-primary', 'danger'],
        ['warning', 'surface'],
        ['info', 'surface'],
        ['primary', 'primary-soft'],
        ['danger', 'danger-soft'],
        ['warning', 'warning-soft'],
        ['info', 'info-soft'],
      ],
      4.5,
    );
  });

  it('bordi dei controlli e focus ≥ 3:1', () => {
    check(
      [
        ['border-strong', 'surface'],
        ['focus', 'surface'],
      ],
      3,
    );
  });

  it('@theme dichiara solo nomi semantici', () => {
    const allowed = new Set([
      '--color-canvas', '--color-surface', '--color-surface-muted', '--color-border', '--color-border-strong',
      '--color-foreground', '--color-muted-foreground', '--color-primary', '--color-primary-hover',
      '--color-primary-soft', '--color-primary-soft-strong', '--color-on-primary', '--color-success',
      '--color-success-soft', '--color-warning', '--color-warning-soft', '--color-danger', '--color-danger-soft',
      '--color-info', '--color-info-soft', '--color-focus', '--radius-control', '--radius-card',
    ]);
    // Niente --font-sans/--font-mono: body e la radice di App usano `font-sans`, quindi
    // ridefinirlo cambierebbe il carattere di tutte le pagine e delle ricevute (tappa 3).
    const declared = [...themeBlock.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]);
    assert.ok(declared.length > 0, '@theme inline vuoto');
    for (const name of declared) {
      assert.ok(allowed.has(name), `${name} non è un nome ammesso in @theme`);
    }
    for (const name of allowed) {
      assert.ok(declared.includes(name), `${name} manca in @theme`);
    }
  });

  it('index.css importa i token dopo tailwind', () => {
    const indexCss = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    const tw = indexCss.indexOf('@import "tailwindcss";');
    const tokens = indexCss.indexOf('@import "./theme/tokens.css";');
    assert.ok(tw >= 0, 'import di tailwind mancante');
    assert.ok(tokens > tw, 'i token vanno importati dopo tailwind');
  });

  it('riduci movimento azzera le transizioni', () => {
    assert.match(tokensCss, /prefers-reduced-motion:\s*reduce/);
    assert.match(tokensCss, /transition-duration:\s*0s/);
  });
});

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Reads the real stylesheet and checks every text/background pair the screens use,
 * in light and in dark. Body text needs 4.5:1 (WCAG AA).
 */
const stylesDir = new URL('./', import.meta.url);
const css = readFileSync(new URL('tokens.css', stylesDir), 'utf8');

const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('@media'));
const vars = new Map<string, string>();
for (const m of rootBlock.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars.set(m[1], m[2].trim());

type Mode = 'light' | 'dark';
type RGB = [number, number, number];

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function resolve(value: string, mode: Mode): RGB {
  const v = value.trim();
  const ref = /^var\(--([\w-]+)\)$/.exec(v);
  if (ref) {
    const next = vars.get(ref[1]);
    if (next === undefined) throw new Error(`missing --${ref[1]}`);
    return resolve(next, mode);
  }
  if (v.startsWith('light-dark(')) {
    const [light, dark] = splitTop(v.slice('light-dark('.length, -1));
    return resolve(mode === 'light' ? light : dark, mode);
  }
  if (v.startsWith('color-mix(')) {
    const [, a, b] = splitTop(v.slice('color-mix('.length, -1));
    const part = /^(.*)\s+(\d+(?:\.\d+)?)%$/.exec(a);
    if (!part) throw new Error(`cannot read color-mix: ${v}`);
    const p = Number(part[2]) / 100;
    const ca = resolve(part[1], mode);
    const cb = resolve(b, mode);
    return [0, 1, 2].map((i) => ca[i] * p + cb[i] * (1 - p)) as RGB;
  }
  if (/^#[0-9a-f]{6}$/i.test(v)) {
    const n = v.slice(1);
    return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
  }
  throw new Error(`cannot read colour: ${v}`);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]: RGB): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [string, string][] = [
  ['text', 'canvas'],
  ['text', 'surface'],
  ['text', 'raised'],
  ['text-muted', 'canvas'],
  ['text-muted', 'surface'],
  ['text-muted', 'raised'],
  ['on-primary', 'primary'],
  ['on-primary', 'primary-hover'],
  ['on-primary', 'primary-pressed'],
  ['link', 'canvas'],
  ['link', 'surface'],
  ['link', 'primary-soft'],
  ['on-primary-soft', 'primary-soft'],
  ['success-text', 'success-ground'],
  ['warning-text', 'warning-ground'],
  ['error-text', 'error-ground'],
  ['success-text', 'surface'],
  ['warning-text', 'surface'],
  ['text', 'primary-soft'],
];

describe('colour contrast', () => {
  for (const mode of ['light', 'dark'] as const) {
    for (const [fg, bg] of PAIRS) {
      it(`${mode}: ${fg} on ${bg} is at least 4.5:1`, () => {
        const ratio = contrast(resolve(`var(--${fg})`, mode), resolve(`var(--${bg})`, mode));
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe('stylesheet rules', () => {
  const PALETTE =
    /^(primary|neutral)-(50|100|200|300|400|500|600|700|800|900)$|^(success|warning|error)-(100|500|700)$|^white$/;

  it('defines colours only as the fixed palette', () => {
    const stray: string[] = [];
    for (const [name, value] of vars) {
      if (/^#[0-9a-f]{3,8}$/i.test(value) && !PALETTE.test(name)) stray.push(name);
    }
    expect(stray).toEqual([]);
  });

  it('has no backdrop-filter anywhere', () => {
    for (const file of readdirSync(stylesDir).filter((f) => f.endsWith('.css'))) {
      expect(readFileSync(new URL(file, stylesDir), 'utf8')).not.toContain('backdrop-filter');
    }
  });
});

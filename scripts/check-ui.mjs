// check-ui: machine checks for the UI rules. Run with `npm run check:ui`.
// Colours and pixel values live only in src/styles/tokens.css.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const problems = [];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));

function checkCss(file, raw) {
  const lines = stripComments(raw).split('\n');
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    const code = line.trim();
    if (code === '') return;
    if (/#[0-9a-fA-F]{3,8}\b/.test(code)) problems.push(`${at} colour literal: use a role token`);
    if (/\b(rgb|rgba|hsl|hsla|oklch)\(/.test(code)) problems.push(`${at} colour function: use a role token`);
    if (/backdrop-filter/.test(code)) problems.push(`${at} backdrop-filter is not allowed`);
    if (/transition(-property)?\s*:\s*all\b/.test(code)) problems.push(`${at} "transition: all" is not allowed`);
    if (/^margin(-[a-z]+)?\s*:/.test(code) && !/^margin\s*:\s*0\s*;/.test(code) && !/^margin-inline\s*:\s*auto\s*;/.test(code)) {
      problems.push(`${at} margin: space blocks with gap in the parent`);
    }
    if (/^box-shadow\s*:/.test(code) && !/var\(--elev-/.test(code)) problems.push(`${at} box-shadow must use an --elev token`);
    if (/^z-index\s*:/.test(code) && !/var\(--layer-/.test(code)) problems.push(`${at} z-index must use a --layer token`);
    if (/!important/.test(code) && !/(animation-|transition-duration)/.test(code)) problems.push(`${at} !important only for reduced motion`);
    if (!code.startsWith('@media')) {
      for (const m of code.matchAll(/(-?\d*\.?\d+)px/g)) {
        if (!['0', '1', '2'].includes(m[1])) problems.push(`${at} raw ${m[0]}: add a token to tokens.css`);
      }
    }
    for (const m of code.matchAll(/(?<![\w-])(\d+(?:\.\d+)?)(ms|s)\b/g)) {
      if (m[0] !== '1ms') problems.push(`${at} literal duration ${m[0]}: use a --speed token`);
    }
  });
}

function checkSource(file, raw) {
  raw.split('\n').forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (/#[0-9a-fA-F]{6}\b/.test(line)) problems.push(`${at} colour literal in source`);
    if (/dangerouslySetInnerHTML/.test(line)) problems.push(`${at} dangerouslySetInnerHTML is not allowed`);
    if (/\bstyle=\{/.test(line) && !/var\(--/.test(line)) problems.push(`${at} inline style: size only through a token`);
    if (/\bconsole\.(log|debug)\(/.test(line) && !file.endsWith('.test.ts')) problems.push(`${at} leftover console output`);
  });
}

for (const file of walk('src')) {
  const text = readFileSync(file, 'utf8');
  if (file.endsWith('.css') && !file.endsWith('tokens.css')) checkCss(file, text);
  else if (/\.(ts|tsx)$/.test(file) && !file.endsWith('.test.ts')) checkSource(file, text);
}

if (problems.length > 0) {
  console.error(`check:ui found ${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('check:ui passed (no colour or pixel literals outside tokens.css, no forbidden properties).');

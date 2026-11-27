// check-bundle: first-load budget. Run after `npm run build`.
// First load = the scripts and styles that index.html loads straight away (Firebase is loaded later, on demand).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const CEILING_JS_KB = 120;
const CEILING_CSS_KB = 30;
const dist = 'dist';
const html = readFileSync(join(dist, 'index.html'), 'utf8');

const refs = new Set();
for (const m of html.matchAll(/(?:src|href)="\/?(assets\/[^"]+)"/g)) refs.add(m[1]);

let js = 0;
let css = 0;
for (const ref of refs) {
  const size = gzipSync(readFileSync(join(dist, ref))).length;
  if (ref.endsWith('.js')) js += size;
  else if (ref.endsWith('.css')) css += size;
}

const kb = (n) => (n / 1024).toFixed(1);
console.log(`first-load JS ${kb(js)} KB gzip (ceiling ${CEILING_JS_KB}), CSS ${kb(css)} KB gzip (ceiling ${CEILING_CSS_KB})`);
if (js / 1024 > CEILING_JS_KB || css / 1024 > CEILING_CSS_KB) {
  console.error('check:bundle failed: raise a ceiling only as a deliberate, explained edit.');
  process.exit(1);
}

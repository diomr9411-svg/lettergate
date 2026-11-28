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

// Secret guard: a production build must never contain the App Check debug token (anyone could use it to pass App Check).
// The token lives only in .env.development.local; we look for it, and for any other *TOKEN / *SECRET value, in every built file.
import { existsSync, readdirSync, statSync } from 'node:fs';
const secretValues = [];
for (const file of ['.env', '.env.local', '.env.production', '.env.production.local', '.env.development.local']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^(VITE_[A-Z0-9_]*(?:TOKEN|SECRET)[A-Z0-9_]*)=(.+)$/.exec(line.trim());
    if (m && m[2].length >= 8) secretValues.push([m[1], m[2]]);
  }
}
const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const leaks = [];
for (const file of walk(dist)) {
  if (!/\.(js|css|html|map|json|txt)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const [name, value] of secretValues) if (text.includes(value)) leaks.push(`${name} found in ${file}`);
}
if (leaks.length > 0) {
  console.error(`check:bundle failed: secret value in the build:\n  ${leaks.join('\n  ')}`);
  process.exit(1);
}
console.log(`secret guard: ${secretValues.length} secret value(s) from local env files checked, none in dist`);

const kb = (n) => (n / 1024).toFixed(1);
console.log(`first-load JS ${kb(js)} KB gzip (ceiling ${CEILING_JS_KB}), CSS ${kb(css)} KB gzip (ceiling ${CEILING_CSS_KB})`);
if (js / 1024 > CEILING_JS_KB || css / 1024 > CEILING_CSS_KB) {
  console.error('check:bundle failed: raise a ceiling only as a deliberate, explained edit.');
  process.exit(1);
}

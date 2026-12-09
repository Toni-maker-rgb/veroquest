import fs from 'node:fs';
import path from 'node:path';

let bad = 0;
const fail = (f, n, msg) => { bad++; console.error('FAIL ' + f + ':' + n + ' ' + msg); };
function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

for (const f of walk('src')) {
  if (!f.endsWith('.ts')) continue;
  const rel = f.replace(/\\/g, '/');
  const noBrowser = /^src\/(domain|application)\//.test(rel);
  const noIdb = /^src\/(domain|application|features)\//.test(rel);
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (/:\s*any\b/.test(l) && !l.includes('any: justified')) fail(rel, i + 1, 'any без обоснования (ТЗ §3)');
    if (/\.innerHTML\s*=/.test(l) && !l.includes('safe: esc')) fail(rel, i + 1, 'innerHTML без пометки safe: esc (ТЗ §25)');
    if (noIdb && /\bindexedDB\b/.test(l)) fail(rel, i + 1, 'прямой indexedDB вне infrastructure (ТЗ §4)');
    if (noBrowser && /\b(document|window|navigator|localStorage)\b/.test(l)) fail(rel, i + 1, 'браузерное API в домене/apply (ТЗ §4.3)');
  });
}
if (bad) { console.error('lint-guards: ' + bad); process.exit(1); }
console.log('lint-guards: OK');
import vm from 'node:vm';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

let bad = 0;
const ok = n => console.log('  OK  ' + n);
const fail = (n, m) => { bad++; console.error('  FAIL ' + n + '\n       ' + m); };

/* 1. Инлайн-скрипты в HTML — классические скрипты */
for (const f of ['index.html', 'app/index.html']) {
  if (!fs.existsSync(f)) continue;
  const html = fs.readFileSync(f, 'utf8');
  const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  blocks.forEach((m, i) => {
    const name = f + ' [inline #' + (i + 1) + ']';
    try { new vm.Script(m[1], { filename: name }); ok(name); }
    catch (e) { fail(name, e.message); }
  });
}

/* 2. Классические JS-файлы */
for (const f of ['app/sw.js', 'app/ny-pro.js']) {
  if (!fs.existsSync(f)) continue;
  try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f }); ok(f); }
  catch (e) { fail(f, e.message); }
}

/* 3. ES-модули .mjs — через node --check (понимает import/export) */
for (const f of ['tools/check-syntax.mjs', 'tools/test-core.mjs', 'tools/gen-license.mjs']) {
  if (!fs.existsSync(f)) continue;
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status === 0) ok(f + ' (module)');
  else fail(f, (r.stderr || 'parse error').trim().split('\n').slice(-2).join(' | '));
}

/* 4. Манифест PWA — JSON + обязательные ключи */
if (fs.existsSync('app/manifest.json')) {
  try {
    const j = JSON.parse(fs.readFileSync('app/manifest.json', 'utf8'));
    if (!j.name || !j.start_url || !Array.isArray(j.icons)) throw new Error('нет ключей name / start_url / icons (проверь пробелы в именах ключей!)');
    ok('app/manifest.json');
  } catch (e) { fail('app/manifest.json', e.message); }
}

if (bad) { console.error('\nSyntax errors: ' + bad); process.exit(1); }
console.log('\nAll syntax checks passed.');
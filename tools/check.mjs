import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';

let bad = 0;
const ok = (n) => console.log('  OK  ' + n);
const fail = (n, m) => { bad++; console.error('  FAIL ' + n + '\n       ' + m); };

function walk(dir, ext) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (!ext || e.name.endsWith(ext)) out.push(p);
  }
  return out;
}

function checkJs(code, name) {
  const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: code, encoding: 'utf8' });
  if (r.status === 0) ok(name);
  else fail(name, (r.stderr || 'parse error').trim().split('\n').slice(0, 3).join(' | '));
}

/* 1. TS-исходники: парсер стирания типов ловит синтаксис и неerasable-конструкции */
for (const f of walk('src', '.ts')) {
  try {
    stripTypeScriptTypes(fs.readFileSync(f, 'utf8'), { mode: 'strip' });
    ok(f.replace(/\\/g, '/') + ' (ts)');
  } catch (e) {
    fail(f, 'TS: ' + String(e.message).split('\n')[0]);
  }
}

/* 2. Собранный JS и service worker: node --check */
for (const f of [...walk('public/js', '.js'), 'public/sw.js']) {
  if (!fs.existsSync(f)) continue;
  checkJs(fs.readFileSync(f, 'utf8'), f.replace(/\\/g, '/'));
}
/* 2b. Продакшен-монолит app/: тот же JS-парсер */
for (const f of walk('app', '.js')) {
  checkJs(fs.readFileSync(f, 'utf8'), f.replace(/\\/g, '/'));
}


/* 3. Инструменты */
for (const f of walk('tools', '.mjs')) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status === 0) ok(f.replace(/\\/g, '/') + ' (module)');
  else fail(f, (r.stderr || 'parse error').trim().split('\n').slice(-2).join(' | '));
}

/* 4. Манифест */
try {
  const j = JSON.parse(fs.readFileSync('public/manifest.json', 'utf8'));
  if (!j.name || !j.start_url || !Array.isArray(j.icons)) throw new Error('нет name / start_url / icons');
  for (const k of Object.keys(j)) if (k !== k.trim()) throw new Error('пробел в ключе: "' + k + '"');
  ok('public/manifest.json');
} catch (e) { fail('public/manifest.json', e.message); }

/* 5. Встроенный ключ лицензий */
try {
  const src = fs.readFileSync('draft/security/licensing/licensing.ts', 'utf8');
  const m = src.match(/\/\*VQ_PUB_START\*\/([\s\S]*?)\/\*VQ_PUB_END\*\//);
  if (!m) throw new Error('нет маркеров VQ_PUB_START/END');
  const k = JSON.parse(m[1]);
  if (!k || k.kty !== 'EC' || k.crv !== 'P-256' || !k.x || !k.y) throw new Error('ключ не встроен — node tools/build.mjs');
  ok('licensing: встроенный публичный ключ EC P-256');
} catch (e) { fail('licensing key', e.message); }

/* 6. Точка входа */
const html = fs.readFileSync('public/index.html', 'utf8');
if (!/js\/main\.js/.test(html)) fail('public/index.html', 'нет подключения js/main.js');
else ok('public/index.html');

/* 6b. Ни один html не ссылается на сторонние font-CDN */
for (const f of ['index.html', 'app/index.html', 'public/index.html']) {
  if (!fs.existsSync(f)) continue;
  const h = fs.readFileSync(f, 'utf8');
  if (/fonts\.(googleapis|gstatic)\.com/.test(h)) fail(f, 'осталась ссылка на font-CDN — нарушает приватность (крит-3)');
  else ok(f + ': без font-CDN');
}


/* 7. Сторож секретов */
const tracked = spawnSync('git', ['ls-files'], { encoding: 'utf8' });
if (tracked.status === 0) {
  const files = tracked.stdout.split(/\r?\n/);
  for (const s of ['tools/pro-key.json', 'tools/last-license.txt', 'tools/licenses.csv']) {
    if (files.includes(s)) fail(s, 'СЕКРЕТ в git! git rm --cached ' + s);
  }
  if (!bad) ok('секреты не отслеживаются git');
}

if (bad) { console.error('\nОшибок: ' + bad); process.exit(1); }
console.log('\nВсе проверки пройдены.');
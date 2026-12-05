import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

let bad = 0;
const ok = n => console.log('  OK  ' + n);
const fail = (n, m) => { bad++; console.error('  FAIL ' + n + '\n       ' + m); };

const JS_TYPES = ['', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'];
const JSON_TYPES = ['application/ld+json', 'application/json', 'importmap', 'speculationrules'];

function checkModuleCode(code, name) {
  const tmp = path.join(os.tmpdir(), 'vq-inline-' + Date.now() + '.mjs');
  fs.writeFileSync(tmp, code);
  const r = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' });
  try { fs.unlinkSync(tmp); } catch (e) {}
  if (r.status === 0) ok(name + ' (module)');
  else fail(name, (r.stderr || 'parse error').trim().split('\n').slice(-2).join(' | '));
}

/* 1. Инлайн-скрипты в HTML — по типу содержимого */
for (const f of ['index.html', 'app/index.html']) {
  if (!fs.existsSync(f)) continue;
  const html = fs.readFileSync(f, 'utf8');
  const re = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, i = 0;
  while ((m = re.exec(html))) {
    i++;
    const attrs = m[1] || '', code = m[2];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const tm = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
    const type = (tm ? tm[1] : '').toLowerCase();
    const name = f + ' [inline #' + i + ']';
    if (JSON_TYPES.includes(type)) {
      try { JSON.parse(code); ok(name + ' (' + type + ')'); }
      catch (e) { fail(name, 'JSON: ' + e.message); }
    } else if (type === 'module') {
      checkModuleCode(code, name);
    } else if (JS_TYPES.includes(type)) {
      try { new vm.Script(code, { filename: name }); ok(name); }
      catch (e) { fail(name, e.message); }
    } else {
      ok(name + ' (type=' + type + ' — пропущен)');
    }
  }
}

/* 2. Классические JS-файлы приложения */
for (const f of ['app/sw.js', 'app/ny-pro.js', 'app/wave2.js']) {
  if (!fs.existsSync(f)) continue;
  try { new vm.Script(fs.readFileSync(f, 'utf8'), { filename: f }); ok(f); }
  catch (e) { fail(f, e.message); }
}

/* 3. Все ES-модули в tools/ */
if (fs.existsSync('tools')) {
  for (const f of fs.readdirSync('tools').filter(x => x.endsWith('.mjs'))) {
    const p = 'tools/' + f;
    const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8' });
    if (r.status === 0) ok(p + ' (module)');
    else fail(p, (r.stderr || 'parse error').trim().split('\n').slice(-2).join(' | '));
  }
}

/* 4. Манифест PWA */
if (fs.existsSync('app/manifest.json')) {
  try {
    const j = JSON.parse(fs.readFileSync('app/manifest.json', 'utf8'));
    if (!j.name || !j.start_url || !Array.isArray(j.icons)) throw new Error('нет ключей name / start_url / icons');
    ok('app/manifest.json');
  } catch (e) { fail('app/manifest.json', e.message); }
}

/* 5. Публичный ключ лицензий */
if (fs.existsSync('app/pro-pub.json')) {
  try {
    const k = JSON.parse(fs.readFileSync('app/pro-pub.json', 'utf8'));
    if (k.kty !== 'EC' || k.crv !== 'P-256' || !k.x || !k.y) throw new Error('ожидается EC P-256 с полями x/y');
    if (String(k.x).includes('REPLACE')) throw new Error('плейсхолдер вместо ключа');
    ok('app/pro-pub.json');
  } catch (e) { fail('app/pro-pub.json', e.message); }
} else {
  fail('app/pro-pub.json', 'файл отсутствует — запусти node tools/gen-license.mjs');
}

/* 6. Сторож секретов: приватное не должно отслеживаться git */
const tracked = spawnSync('git', ['ls-files'], { encoding: 'utf8' });
if (tracked.status === 0) {
  const files = tracked.stdout.split(/\r?\n/);
  for (const s of ['tools/pro-key.json', 'tools/last-license.txt', 'tools/licenses.csv']) {
    if (files.includes(s)) fail(s, 'СЕКРЕТ в git! Выполни: git rm --cached ' + s);
  }
  if (!bad) ok('секреты не отслеживаются git');
}

if (bad) { console.error('\nSyntax errors: ' + bad); process.exit(1); }
console.log('\nAll syntax checks passed.');
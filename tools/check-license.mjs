import fs from 'node:fs';
import crypto from 'node:crypto';

const MARK = /\/\*VQ_PUB_START\*\/([\s\S]*?)\/\*VQ_PUB_END\*\//;
const clean = s => String(s).replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '').replace(/\s+/g, '').replace(/^["'«]+|["'»]+$/g, '');
const b64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Buffer.from(s, 'base64'); };
const fp = k => k && k.x ? k.x.slice(0, 12) : '(нет ключа)';

if (!fs.existsSync('tools/pro-key.json')) { console.error('Нет tools/pro-key.json — сначала node tools/build.mjs'); process.exit(1); }
const pair = JSON.parse(fs.readFileSync('tools/pro-key.json', 'utf8')).pub;
console.log('Текущая пара (приватный ключ), x: ' + fp(pair));

if (!fs.existsSync('tools/last-license.txt')) { console.error('Нет tools/last-license.txt — выдай: node tools/make-license.mjs pro "Тест"'); process.exit(1); }
const code = clean(fs.readFileSync('tools/last-license.txt', 'utf8'));
const m = code.match(/^VQPRO2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
if (!m) { console.error('FAIL: last-license.txt повреждён или не VQPRO2'); process.exit(1); }
const sig = b64u(m[2]);
const body = Buffer.from(m[1], 'utf8');
console.log('Байт подписи: ' + sig.length + ' (норма 64)');

let diskBad = false;
for (const f of ['app/pro.js', 'draft/security/licensing/licensing.ts']) {
  if (!fs.existsSync(f)) { console.log('SKIP ' + f); continue; }
  const mm = fs.readFileSync(f, 'utf8').match(MARK);
  const pub = mm ? JSON.parse(mm[1]) : null;
  const sameKey = pub && pub.x === pair.x && pub.y === pair.y;
  console.log('\n' + f);
  console.log('  встроенный ключ x: ' + fp(pub) + (sameKey ? '  (= текущей паре)' : '  (≠ текущей паре!)'));
  if (!pub) { console.log('  FAIL: ключ не встроен — node tools/sync-pro.mjs'); diskBad = true; continue; }
  const key = await crypto.webcrypto.subtle.importKey('jwk', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, body);
  console.log('  проверка лицензии: ' + (ok ? 'OK ✅' : 'FAIL ❌'));
  if (!ok) diskBad = true;
}

console.log('');
if (diskBad) {
  console.log('ВЫВОД: лицензия/ключ на диске рассинхронизированы. Выполни Шаг 2.');
  process.exit(1);
} else {
  console.log('ВЫВОД: на диске всё сходится ✅. Если браузер всё равно отказывает — это кэш. Выполни Шаг 3.');
}
import crypto from 'node:crypto';
import fs from 'node:fs';

const KEYFILE = 'tools/pro-key.json';
if (!fs.existsSync(KEYFILE)) {
  console.error('Нет tools/pro-key.json — сначала выполни: node tools/build.mjs');
  process.exit(1);
}
const keys = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
const pub = { kty: keys.pub.kty, crv: keys.pub.crv, x: keys.pub.x, y: keys.pub.y };

const sku = process.argv[2] || 'pro';
const name = process.argv[3] || '';
const payload = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sku, name, issued: Date.now() };
const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
const sig = crypto.sign('sha256', Buffer.from(body, 'utf8'), {
  key: crypto.createPrivateKey(keys.priv),
  dsaEncoding: 'ieee-p1363'
}).toString('base64url');
const code = 'VQPRO2.' + body + '.' + sig;

const embeddedSrc = fs.readFileSync('draft/security/licensing/licensing.ts', 'utf8');
const m = embeddedSrc.match(/\/\*VQ_PUB_START\*\/([\s\S]*?)\/\*VQ_PUB_END\*\//);
const embedded = m ? JSON.parse(m[1]) : null;
if (!embedded || embedded.x !== pub.x || embedded.y !== pub.y) {
  console.error('Встроенный ключ расходится с парой — выполни node tools/build.mjs и повтори.');
  process.exit(1);
}
const pubKey = await crypto.webcrypto.subtle.importKey('jwk', embedded, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
const okVerify = await crypto.webcrypto.subtle.verify(
  { name: 'ECDSA', hash: 'SHA-256' }, pubKey,
  Buffer.from(sig, 'base64url'), Buffer.from(body, 'utf8'));
if (!okVerify || Buffer.from(sig, 'base64url').length !== 64) {
  console.error('SELF-CHECK FAIL — лицензия НЕ выдана.');
  process.exit(1);
}

fs.writeFileSync('tools/last-license.txt', code, 'utf8');
const log = 'tools/licenses.csv';
if (!fs.existsSync(log)) fs.writeFileSync(log, 'issued,id,sku,name,code\n');
fs.appendFileSync(log, `${new Date().toISOString()},${payload.id},${sku},"${name}",${code}\n`);

console.log('SKU:        ' + sku + (name ? ' · ' + name : ''));
console.log('Sig bytes:  64 (P1363)');
console.log('SELF-CHECK: OK — встроенный ключ принимает подпись');
console.log('Файл:       tools/last-license.txt  ← загрузи кнопкой в приложении или скопируй целиком');
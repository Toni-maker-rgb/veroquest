import fs from 'node:fs';
import crypto from 'node:crypto';

const MARK = /\/\*VQ_PUB_START\*\/([\s\S]*?)\/\*VQ_PUB_END\*\//;
const keys = JSON.parse(fs.readFileSync('tools/pro-key.json', 'utf8'));
const disk = { kty: keys.pub.kty, crv: keys.pub.crv, x: keys.pub.x, y: keys.pub.y };

function embedded(f) {
  if (!fs.existsSync(f)) return null;
  const m = fs.readFileSync(f, 'utf8').match(MARK);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
async function verify(pub, code) {
  const m = code.match(/^VQPRO2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!m || !pub || !pub.x) return false;
  const k = await crypto.webcrypto.subtle.importKey('jwk', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, Buffer.from(m[2], 'base64url'), Buffer.from(m[1], 'utf8'));
}
const same = (a, b) => !!(a && b && a.x === b.x && a.y === b.y);

const code = fs.existsSync('tools/last-license.txt') ? fs.readFileSync('tools/last-license.txt', 'utf8').trim() : '';
const appKey = embedded('app/pro.js');
const srcKey = embedded('draft/security/licensing/licensing.ts');

console.log('ключ на диске (pro-key.json)   x:', disk.x.slice(0, 12));
console.log('ключ в app/pro.js              x:', appKey && appKey.x ? appKey.x.slice(0, 12) : 'НЕТ КЛЮЧА');
console.log('ключ в src/.../licensing.ts    x:', srcKey && srcKey.x ? srcKey.x.slice(0, 12) : 'НЕТ КЛЮЧА');
console.log('app/pro.js == диск:', same(appKey, disk));
console.log('src       == диск:', same(srcKey, disk));
if (code) {
  console.log('лицензия проходит ключом диска :', await verify(disk, code));
  console.log('лицензия проходит ключом app   :', await verify(appKey, code));
} else console.log('tools/last-license.txt отсутствует');
import crypto from 'node:crypto';
import fs from 'node:fs';

const KEYFILE = 'tools/pro-key.json';
let keys;
if (fs.existsSync(KEYFILE)) {
  keys = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
} else {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  keys = { pub: publicKey.export({ format: 'jwk' }), priv: privateKey.export({ format: 'pem', type: 'pkcs8' }) };
  fs.writeFileSync(KEYFILE, JSON.stringify(keys, null, 1));
}
if (!fs.existsSync('app')) fs.mkdirSync('app');
fs.writeFileSync('app/pro-pub.json', JSON.stringify({ kty: keys.pub.kty, crv: keys.pub.crv, x: keys.pub.x, y: keys.pub.y }), 'utf8');

const sku = process.argv[2] || 'pro';
const name = process.argv[3] || '';
const payload = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sku, name, issued: Date.now() };
const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
const sig = crypto.sign('sha256', Buffer.from(body, 'utf8'), crypto.createPrivateKey(keys.priv)).toString('base64url');
const code = 'VQPRO2.' + body + '.' + sig;

if (!fs.existsSync('tools')) fs.mkdirSync('tools');
fs.writeFileSync('tools/last-license.txt', code, 'utf8');
const log = 'tools/licenses.csv';
if (!fs.existsSync(log)) fs.writeFileSync(log, 'issued,id,sku,name,code\n');
fs.appendFileSync(log, `${new Date().toISOString()},${payload.id},${sku},"${name}",${code}\n`);

console.log('SKU:      ' + sku + (name ? ' · ' + name : ''));
console.log('Длина:    ' + code.length + ' символов');
console.log('Ключ:     app/pro-pub.json (публичный, коммитится)');
console.log('Файл:     tools/last-license.txt  ← открой и скопируй ЦЕЛИКОМ или загрузи кнопкой в приложении');
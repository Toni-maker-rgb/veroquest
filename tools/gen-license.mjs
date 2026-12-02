import fs from 'node:fs';

const PRO_SECRET = 'VQ-PRO-SEAL-2026-veroquest';

function seal(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64url');

const sku = process.argv[2] || 'pro';
const name = process.argv[3] || '';
const payload = {
  id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  sku, name, issued: Date.now()
};
const body = b64u(JSON.stringify(payload));
const code = 'VQPRO1.' + body + '.' + seal(body + PRO_SECRET);

const log = 'tools/licenses.csv';
if (!fs.existsSync('tools')) fs.mkdirSync('tools');
if (!fs.existsSync(log)) fs.writeFileSync(log, 'issued,id,sku,name,code\n');
fs.appendFileSync(log, `${new Date().toISOString()},${payload.id},${sku},"${name}",${code}\n`);

console.log('\nSKU:      ' + sku + (name ? '  ·  ' + name : ''));
console.log('LICENSE:  ' + code + '\n');
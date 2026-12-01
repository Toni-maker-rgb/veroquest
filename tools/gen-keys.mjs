import { webcrypto as crypto } from 'node:crypto';
import fs from 'node:fs';
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = await crypto.subtle.exportKey('jwk', pair.publicKey);
const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
fs.writeFileSync('tools/.license-private.jwk.json', JSON.stringify(priv, null, 2));
console.log('\n=== ПУБЛИЧНЫЙ JWK (вставь в app/index.html как VQ_PUB_JWK) ===\n');
console.log(JSON.stringify(pub));
console.log('\nПриватный ключ сохранён в tools/.license-private.jwk.json — НЕ коммить его.\n');
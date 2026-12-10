import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

const KEYFILE = 'tools/pro-key.json';
const LICFILE = 'draft/security/licensing/licensing.ts';
const hasKeys = fs.existsSync(KEYFILE) && fs.existsSync(LICFILE);
const MARK = /\/\*VQ_PUB_START\*\/([\s\S]*?)\/\*VQ_PUB_END\*\//;

test('ECDSA: подпись генератора проходит WebCrypto-проверку (P1363)', { skip: !hasKeys }, async () => {
  const keys = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
  const src = fs.readFileSync(LICFILE, 'utf8');
  const m = src.match(MARK);
  assert.ok(m, 'маркеры VQ_PUB_START/END найдены в licensing.ts');
  const pub = JSON.parse(m[1]);
  assert.equal(pub.x, keys.pub.x, 'встроенный ключ совпадает с приватной парой');
  assert.equal(pub.y, keys.pub.y, 'встроенный ключ совпадает с приватной парой');

  const payload = { id: 'Ltest', sku: 'pro', name: '', issued: Date.now() };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.sign('sha256', Buffer.from(body, 'utf8'), {
    key: crypto.createPrivateKey(keys.priv),
    dsaEncoding: 'ieee-p1363'
  }).toString('base64url');
  assert.equal(Buffer.from(sig, 'base64url').length, 64, 'сигнатура P1363 = 64 байта');

  const pubKey = await crypto.webcrypto.subtle.importKey('jwk', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.webcrypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, pubKey,
    Buffer.from(sig, 'base64url'), Buffer.from(body, 'utf8'));
  assert.equal(ok, true, 'WebCrypto принимает подпись генератора');

  const tampered = body.slice(0, -2) + (body.endsWith('A') ? 'B' : 'A');
  const bad = await crypto.webcrypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, pubKey,
    Buffer.from(sig, 'base64url'), Buffer.from(tampered, 'utf8'));
  assert.equal(bad, false, 'подделка отклоняется');
});

test('формат VQPRO2 строго проверяется регуляркой', () => {
  const re = /^VQPRO2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;
  assert.ok(re.test('VQPRO2.eyJhIjoxfQ.AAAA'));
  assert.ok(!re.test('VQPRO1.eyJhIjoxfQ.0123456789abcdef'));
  assert.ok(!re.test('VQPRO2.eyJhIjoxfQ'));
  assert.ok(!re.test('VQPRO2.eyJ hIjoxfQ.AAAA'));
});
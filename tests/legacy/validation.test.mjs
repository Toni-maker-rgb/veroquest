import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, clamp, fnv64, b64enc, b64dec, b64uDec, cleanCode, rng } from '../../draft-public/js/security/validation/validation.js';
import { dateStr, parseDate, dayNow, fmtTime } from '../../draft-public/js/domain/time.js';
import { validPinFormat } from '../../draft-public/js/security/pin-lock/pin-lock.js';

test('esc защищает от инъекций', () => {
  assert.equal(esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(esc(null), '');
});

test('clamp держит границы', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-5, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test('fnv64 детерминирован и различает строки', () => {
  assert.equal(fnv64('abc'), fnv64('abc'));
  assert.notEqual(fnv64('abc'), fnv64('abd'));
  assert.equal(fnv64('abc').length, 16);
});

test('base64 round-trip для бинарных данных', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 255, 128]);
  assert.deepEqual(b64dec(b64enc(bytes)), bytes);
});

test('b64uDec понимает base64url без padding', () => {
  const json = '{"a":1}';
  const u = Buffer.from(json, 'utf8').toString('base64url');
  assert.equal(new TextDecoder().decode(b64uDec(u)), json);
});

test('cleanCode убирает пробелы, переносы, невидимые символы и префикс', () => {
  const code = 'VQPRO2.eyJhIjoxfQ.abc';
  assert.equal(cleanCode('ЛИЦЕНЗИЯ: VQPRO2.eyJh\nIjoxfQ. abc\u200b'), 'VQPRO2.eyJhIjoxfQ.abc');
  assert.equal(cleanCode('  "' + code + '"  '), code);
});

test('даты обратимы', () => {
  for (const d of [1000, 20000, 21345, dayNow()]) assert.equal(parseDate(dateStr(d)), d);
  assert.equal(parseDate('не дата'), null);
});

test('fmtTime форматирует часы и минуты', () => {
  assert.equal(fmtTime(65000), '01:05');
  assert.equal(fmtTime(3725000), '1:02:05');
});

test('rng воспроизводим по seed', () => {
  const a = rng(42);
  const b = rng(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test('PIN принимает 4–8 цифр и отклоняет остальное', () => {
  assert.equal(validPinFormat('1234'), true);
  assert.equal(validPinFormat('12345678'), true);
  assert.equal(validPinFormat('123'), false);
  assert.equal(validPinFormat('12ab'), false);
});
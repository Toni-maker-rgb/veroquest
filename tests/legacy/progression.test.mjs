import test from 'node:test';
import assert from 'node:assert/strict';
import { xpReq } from '../../draft-public/js/domain/progression/progression.js';
import { freshState } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { setState, S } from '../../draft-public/js/app/app-state.js';
import { levelLoop } from '../../draft-public/js/domain/progression/progression.js';
import { TASKS, ALL_TASKS, CATS } from '../../draft-public/js/domain/catalog.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };

test('xpReq стартует с нуля и монотонно растёт', () => {
  assert.equal(xpReq(1), 0);
  assert.equal(xpReq(2), 100);
  for (let l = 2; l < 40; l++) assert.ok(xpReq(l + 1) > xpReq(l), 'уровень ' + l);
});

test('каталог: 5 сфер, у каждой 105 заданий, все id уникальны', () => {
  assert.equal(CATS.length, 5);
  for (const c of CATS) assert.equal(TASKS[c].length, 105);
  assert.equal(ALL_TASKS.length, 525);
  assert.equal(new Set(ALL_TASKS.map((t) => t.id)).size, 525);
});

test('сложность 7 требует уровень 11 и даёт 100 XP', () => {
  const hard = ALL_TASKS.filter((t) => t.diff === 7);
  assert.ok(hard.length > 0);
  for (const t of hard) {
    assert.equal(t.min, 11);
    assert.equal(t.xp, 100);
    assert.equal(t.cp, 15);
  }
});

test('levelLoop догоняет уровень по накопленному XP', () => {
  setState(freshState('Test'));
  S().xp = xpReq(5);
  const up = levelLoop();
  assert.equal(up, true);
  assert.equal(S().level, 5);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { setState, S } from '../../draft-public/js/app/app-state.js';
import { assetAdd, assetDrop, getSeries, deltaToday } from '../../draft-public/js/domain/assets/assets.js';
import { dayNow } from '../../draft-public/js/domain/time.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };

test('assetAdd поднимает индекс и пик', () => {
  setState(freshState('Test'));
  assetAdd(50, 'task', 'up');
  assert.equal(S().asset.value, 1050);
  assert.equal(S().asset.peak, 1050);
  assert.equal(S().asset.started, true);
  assert.equal(S().asset.feed[0].points, 50);
});

test('assetDrop не опускает индекс ниже 100', () => {
  setState(freshState('Test'));
  S().asset.value = 150;
  S().asset.started = true;
  assetDrop(90, '', 'crash');
  assert.equal(S().asset.value, 100);
  assert.equal(S().asset.crashedEver, true);
});

test('падение на 6% считается от текущего значения', () => {
  setState(freshState('Test'));
  S().asset.value = 1000;
  assetDrop(6, '', 'crash');
  assert.equal(S().asset.value, 940);
});

test('getSeries возвращает ровно range точек и помечает пропуски', () => {
  setState(freshState('Test'));
  const today = dayNow();
  S().days[String(today - 2)] = { done: 0, xp: 0, missed: 0, crash: true, mood: null, notes: [], log: [], photos: 0, ts: Date.now() };
  const s = getSeries(30);
  assert.equal(s.length, 30);
  assert.equal(s[s.length - 1].d, today);
  assert.equal(s.find((p) => p.d === today - 2).crash, true);
});

test('deltaToday compares against previous close', () => {
  setState(freshState('Test'));
  const today = dayNow();
  S().asset.series = [{ d: today - 1, v: 1000 }, { d: today, v: 1100 }];
  S().asset.value = 1100;
  assert.equal(Math.round(deltaToday()), 10);
});
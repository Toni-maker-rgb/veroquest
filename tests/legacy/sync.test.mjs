import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { mergeState, makeSyncCode, parseSyncCode } from '../../draft-public/js/infrastructure/sync/sync.js';
import { makeEnvelope, verifyEnv, envelopeSync } from '../../draft-public/js/infrastructure/storage/storage.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};

test('конверт подписывается и проверяется', async () => {
  const s = freshState('Test');
  s.meta.updatedAt = Date.now();
  const env = await makeEnvelope(s);
  assert.equal(await verifyEnv(env), true);
  env.data.coins = 999999;
  assert.equal(await verifyEnv(env), false, 'подделка данных отклоняется');
});

test('синхронный конверт тоже валиден', async () => {
  const s = freshState('Test');
  s.meta.updatedAt = Date.now();
  assert.equal(await verifyEnv(envelopeSync(s)), true);
});

test('код синхронизации создаётся и разбирается без пароля', async () => {
  const s = freshState('Test');
  s.name = 'Алекс';
  s.coins = 42;
  s.meta.updatedAt = Date.now();
  const code = await makeSyncCode(s, '');
  assert.match(code, /^VQ4\.[EP][GR]\./);
  const env = await parseSyncCode(code, '');
  assert.equal(env.data.name, 'Алекс');
  assert.equal(env.data.coins, 42);
});

test('код с паролем требует пароль и отклоняет неверный', async () => {
  const s = freshState('Test');
  s.meta.updatedAt = Date.now();
  const code = await makeSyncCode(s, 'secret123');
  assert.match(code, /^VQ4\.E/);
  await assert.rejects(() => parseSyncCode(code, ''), /pass/);
  await assert.rejects(() => parseSyncCode(code, 'wrong-pass'), /pass/);
  const env = await parseSyncCode(code, 'secret123');
  assert.equal(env.app, 'veroquest');
});

test('merge: монеты по max, заметки дедуплицируются, цели не теряются', () => {
  const a = freshState('A');
  const b = freshState('B');
  a.coins = 5;
  b.coins = 9;
  a.streak.best = 4;
  b.streak.best = 7;
  a.days['100'] = { done: 1, xp: 10, missed: 0, crash: false, mood: null, notes: [{ id: 'n1', text: 'x', ts: 1 }], log: [], photos: 0, ts: 1 };
  b.days['100'] = { done: 2, xp: 20, missed: 0, crash: false, mood: 3, notes: [{ id: 'n1', text: 'x', ts: 1 }, { id: 'n2', text: 'y', ts: 2 }], log: [], photos: 1, ts: 2 };
  b.goals = [{ id: 'g1', title: 'Новая', cat: 'reading', target: 10, unit: 'стр', progress: 3, created: 1, deadline: 99, status: 'active', linked: false, doneAt: 0, updatedAt: 5 }];
  const { merged, rep } = mergeState(a, b);
  assert.equal(merged.coins, 9);
  assert.equal(merged.streak.best, 7);
  assert.equal(merged.days['100'].notes.length, 2);
  assert.equal(merged.days['100'].mood, 3);
  assert.equal(merged.days['100'].photos, 1);
  assert.equal(merged.goals.length, 1);
  assert.equal(rep.goals, 1);
  assert.equal(rep.notes, 1);
});

test('merge не откатывает завершённую цель обратно в active', () => {
  const a = freshState('A');
  const b = freshState('B');
  const goal = { id: 'g1', title: 'X', cat: 'health', target: 10, unit: 'раз', progress: 10, created: 1, deadline: 99, status: 'done', linked: false, doneAt: 100, updatedAt: 100 };
  a.goals = [structuredClone(goal)];
  b.goals = [{ ...structuredClone(goal), status: 'active', progress: 4, updatedAt: 500 }];
  const { merged } = mergeState(a, b);
  assert.equal(merged.goals[0].status, 'done');
  assert.equal(merged.goals[0].progress, 10);
});
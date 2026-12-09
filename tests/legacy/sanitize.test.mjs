import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeState, stripDangerous, safeAssign } from '../../draft-public/js/security/validation/sanitize.js';
import { freshState, hydrate } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { mergeState } from '../../draft-public/js/infrastructure/sync/sync.js';

test('stripDangerous удаляет __proto__/constructor/prototype рекурсивно', () => {
  const o = JSON.parse('{"a":{"__proto__":{"x":1},"ok":2},"constructor":{"y":3},"b":[{"prototype":{}}]}');
  stripDangerous(o);
  assert.equal(Object.prototype.hasOwnProperty.call(o.a, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(o, 'constructor'), false);
  assert.equal(o.a.ok, 2);
});

test('merge: pollution через history привычки не проходит', () => {
  const a = freshState('A');
  const b = freshState('B');
  a.habits = [{ id: 'h1', emoji: '💧', name: 'Вода', history: {} }];
  b.habits = [{ id: 'h1', emoji: '💧', name: 'Вода', history: JSON.parse('{"__proto__":{"polluted":true},"2026-01-01":true}') }];
  const { merged } = mergeState(a, b);
  assert.equal({}.polluted, undefined, 'Object.prototype не загрязнён');
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(merged.habits[0].history, '__proto__'), false);
  assert.equal(merged.habits[0].history['2026-01-01'], true);
});

test('мусорные типы: hydrate производит валидное состояние', () => {
  const s = hydrate({
    coins: 'abc', level: -5, goals: {}, habits: 'x',
    days: { bad: {}, 100: { notes: 'no', done: '2' } },
    asset: { value: -50 }, streak: { n: 'xx' }
  }, 'T');
  assert.equal(s.coins, 0);
  assert.equal(s.level, 1);
  assert.deepEqual(s.goals, []);
  assert.deepEqual(s.habits, []);
  assert.equal(s.days['100'].done, 2);
  assert.deepEqual(s.days['100'].notes, []);
  assert.equal(s.days['bad'], undefined);
  assert.ok(s.asset.value >= 100);
  assert.equal(s.streak.n, 0);
});

test('бомбы размера: заметки и тексты обрезаются', () => {
  const bomb = { days: { 100: { notes: Array(600).fill({ id: 'n', text: 'x'.repeat(5000), ts: 1 }) } } };
  const s = hydrate(bomb, 'T');
  assert.ok(s.days['100'].notes.length <= 500);
  assert.ok(s.days['100'].notes[0].text.length <= 2000);
});

test('safeAssign пропускает опасные ключи', () => {
  const t = {};
  safeAssign(t, JSON.parse('{"__proto__":{"p":1},"ok":true}'));
  assert.equal({}.p, undefined);
  assert.equal(t.ok, true);
});

test('чистое состояние не меняется ни на байт (совместимость с подписью)', () => {
  const s = freshState('T');
  const before = JSON.stringify(s);
  sanitizeState(s);
  assert.equal(JSON.stringify(s), before);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { mergeState } from '../../draft-public/js/infrastructure/sync/sync.js';

const goal = (id, updatedAt) => ({ id, title: 'G', cat: 'reading', target: 10, unit: 'стр', progress: 1, created: 1, deadline: 99, status: 'active', linked: false, doneAt: 0, updatedAt });
const habit = (id, updatedAt) => ({ id, emoji: '💧', name: 'Вода', history: { '2026-01-01': true }, updatedAt });
const note = (id, ts) => ({ id, text: 'n', ts });
const day = (notes) => ({ done: 1, xp: 1, missed: 0, crash: false, mood: null, notes, log: [], photos: 0, ts: 1 });

test('удалённая цель не воскрешает при синхронизации', () => {
  const a = freshState('A'); const b = freshState('B');
  b.goals = [goal('g1', 100)];
  a.deleted = { g1: 200 };
  const { merged } = mergeState(a, b);
  assert.equal(merged.goals.length, 0);
  assert.equal(merged.deleted.g1, 200);
});

test('tombstones объединяются по max и传播ятся в обе стороны', () => {
  const a = freshState('A'); const b = freshState('B');
  a.deleted = { g1: 100 }; b.deleted = { g1: 300, h1: 50 };
  const { merged } = mergeState(a, b);
  assert.equal(merged.deleted.g1, 300);
  assert.equal(merged.deleted.h1, 50);
});

test('правка после удаления воскрешает цель (LWW)', () => {
  const a = freshState('A'); const b = freshState('B');
  a.deleted = { g1: 100 };
  b.goals = [goal('g1', 400)];
  const { merged } = mergeState(a, b);
  assert.equal(merged.goals.length, 1);
  assert.equal(merged.deleted.g1, undefined);
});

test('удалённая привычка не воскрешает', () => {
  const a = freshState('A'); const b = freshState('B');
  b.habits = [habit('h1', 100)];
  a.deleted = { h1: 200 };
  const { merged } = mergeState(a, b);
  assert.equal(merged.habits.length, 0);
});

test('undo после удаления: привычка возвращается и переживает sync', () => {
  const a = freshState('A'); const b = freshState('B');
  a.habits = [habit('h1', 900)];
  a.deleted = {};
  b.deleted = { h1: 200 };
  const { merged } = mergeState(a, b);
  assert.equal(merged.habits.length, 1);
  assert.equal(merged.deleted.h1, undefined);
});

test('удалённая заметка не воскрешает, отредактированная — живёт', () => {
  const a = freshState('A'); const b = freshState('B');
  b.days = { 100: day([note('n1', 100), note('n2', 100)]) };
  a.deleted = { n1: 200, n2: 50 };
  const { merged } = mergeState(a, b);
  const ids = merged.days['100'].notes.map((n) => n.id);
  assert.deepEqual(ids, ['n2']);
});

test('бомба tombstones обрезается до 5000', () => {
  const a = freshState('A'); const b = freshState('B');
  const bomb = {};
  for (let i = 0; i < 6000; i++) bomb['x' + i] = i;
  a.deleted = bomb;
  const { merged } = mergeState(a, b);
  assert.ok(Object.keys(merged.deleted).length <= 5000);
});
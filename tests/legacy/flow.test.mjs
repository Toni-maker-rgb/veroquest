import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { setState, S, commit, persistNow } from '../../draft-public/js/app/app-state.js';
import { readRaw, verifyEnv } from '../../draft-public/js/infrastructure/storage/storage.js';
import { hydrate } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { ensureQuest, ensureEvent, ensureDay } from '../../draft-public/js/domain/progression/daily.js';
import { todayTasks, acceptChallenge, executeTask, expireCheck } from '../../draft-public/js/domain/tasks/tasks.js';
import { createGoal, goalProgress, removeGoal } from '../../draft-public/js/domain/goals/goals.js';
import { addHabit, toggleHabit, habitStreak } from '../../draft-public/js/domain/habits/habits.js';
import { checkAch } from '../../draft-public/js/domain/achievements/achievements.js';
import { setAchQuiet } from '../../draft-public/js/domain/achievements/achievements.js';
import { dayNow, dateStr } from '../../draft-public/js/domain/time.js';
import { makeSyncCode, parseSyncCode, mergeState } from '../../draft-public/js/infrastructure/sync/sync.js';

const elStub = () => ({
  style: {}, dataset: {},
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, remove() {}, setAttribute() {}, addEventListener() {}, removeEventListener() {},
  querySelector: () => null, querySelectorAll: () => [], getContext: () => null,
  focus() {}, click() {}, innerHTML: '', textContent: '', value: ''
});
globalThis.document = {
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  createElement: elStub, body: elStub(), head: elStub(),
  addEventListener() {}, removeEventListener() {}, hidden: false, fonts: null
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.devicePixelRatio = 1;
globalThis.innerWidth = 800;
globalThis.innerHeight = 600;
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };

function boot() {
  store.clear();
  setState(freshState('E2E'));
  const s = S();
  s.onboarded = true;
  s.name = 'Испытатель';
  s.level = 12;
  s.xp = 5000;
  setAchQuiet(true);
  ensureQuest();
  ensureEvent();
  return s;
}

test('E2E: онбординг → вызов → выполнение → индекс → цель → привычка → сохранение → перезагрузка', async () => {
  const s = boot();
  const startValue = s.asset.value;

  const list = todayTasks('training');
  assert.ok(list.length >= 4, 'набор заданий дня не пуст');
  const task = list[0];
  acceptChallenge('training', task.id);
  assert.ok(S().active[task.id], 'вызов принят');

  const res = executeTask('training', task.id);
  assert.equal(res.ok, true);
  assert.ok(res.xp > 0);
  assert.ok(S().asset.value > startValue, 'индекс вырос');
  assert.equal(S().streak.n, 1);
  assert.equal(S().days[String(dayNow())].done, 1);
  assert.ok(!S().active[task.id], 'вызов закрыт');

  const goal = createGoal({ title: 'Прочитать книгу', cat: 'reading', target: 3, unit: 'стр', deadline: dayNow() + 10, linked: true });
  goalProgress(goal.id, 1);
  goalProgress(goal.id, 1);
  assert.equal(S().goals.find((g) => g.id === goal.id).progress, 2);
  goalProgress(goal.id, 1);
  assert.equal(S().goals.find((g) => g.id === goal.id).status, 'done');
  assert.equal(S().counters.goalsDone, 1);

  const habit = addHabit('💧', 'Вода 2 л');
  toggleHabit(habit.id, dateStr(dayNow()));
  assert.equal(habitStreak(S().habits[0]), 1);
  toggleHabit(habit.id, dateStr(dayNow()));
  assert.equal(habitStreak(S().habits[0]), 0);
  toggleHabit(habit.id, dateStr(dayNow()));

  ensureDay(dayNow()).notes.unshift({ id: 'n-e2e', text: 'День прошёл честно', ts: Date.now() });
  checkAch();
  assert.ok(S().ach.first, 'достижение «Первый шаг» открыто');
  assert.ok(S().ach.g1, 'достижение «Первая цель» открыто');
  assert.ok(S().ach.n1, 'достижение «Летописец» открыто');

  commit();
  await persistNow();
  const raw = readRaw();
  assert.ok(raw, 'снимок записан');
  assert.equal(await verifyEnv(raw), true, 'подпись снимка валидна');

  const restored = hydrate(raw.data, 'E2E-2');
  setState(restored);
  assert.equal(S().name, 'Испытатель');
  assert.equal(S().counters.goalsDone, 1);
  assert.equal(S().habits.length, 1);
  assert.ok(S().asset.value > startValue);
});

test('E2E: удаление цели с восстановлением через undo-данные', () => {
  boot();
  const g = createGoal({ title: 'Временная', cat: 'health', target: 5, unit: 'раз', deadline: dayNow() + 5, linked: false });
  assert.equal(S().goals.length, 1);
  const snapshot = structuredClone(S().goals[0]);
  removeGoal(g.id);
  assert.equal(S().goals.length, 0);
  S().goals.splice(0, 0, snapshot);
  commit();
  assert.equal(S().goals.length, 1);
  assert.equal(S().goals[0].title, 'Временная');
});

test('E2E: просроченный вызов проваливается и роняет индекс', () => {
  boot();
  const task = todayTasks('study')[0];
  acceptChallenge('study', task.id);
  S().active[task.id].deadline = Date.now() - 1000;
  const before = S().asset.value;
  expireCheck();
  assert.ok(!S().active[task.id], 'вызов снят');
  assert.ok(S().asset.value < before, 'индекс упал');
  assert.ok(S().cooldown[task.id] > Date.now(), 'назначен откат');
});

test('E2E: перенос на второе устройство через код объединяет прогресс', async () => {
  boot();
  createGoal({ title: 'Цель А', cat: 'finance', target: 1000, unit: '₽', deadline: dayNow() + 30, linked: false });
  S().coins = 15;
  S().meta.updatedAt = Date.now();
  const code = await makeSyncCode(S(), 'pass1234');

  const deviceB = freshState('Device-B');
  deviceB.onboarded = true;
  deviceB.coins = 40;
  deviceB.days[String(dayNow())] = { done: 2, xp: 30, missed: 0, crash: false, mood: 4, notes: [{ id: 'nb', text: 'заметка B', ts: Date.now() }], log: [], photos: 0, ts: Date.now() };
  deviceB.meta.updatedAt = Date.now();

  const env = await parseSyncCode(code, 'pass1234');
  const { merged, rep } = mergeState(deviceB, env.data);
  setState(merged);
  assert.equal(S().coins, 40);
  assert.equal(S().goals.length, 1);
  assert.equal(S().goals[0].title, 'Цель А');
  assert.equal(rep.goals, 1);
  assert.equal(S().days[String(dayNow())].notes.length, 1);
  assert.ok(S().meta.devices[deviceB.meta.deviceId]);
});
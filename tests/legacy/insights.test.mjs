import test from 'node:test';
import assert from 'node:assert/strict';
import { freshState } from '../../draft-public/js/infrastructure/migrations/migrations.js';
import { setState } from '../../draft-public/js/app/app-state.js';
import { computeInsights } from '../../draft-public/js/features/insights/insights.js';
import { dayNow } from '../../draft-public/js/domain/time.js';

function mk() {
  const s = freshState('T');
  const today = dayNow();
  s.asset.series = [{ d: today - 365, v: 1000 }, { d: today - 180, v: 1100 }, { d: today, v: 1210 }];
  for (let i = 0; i < 10; i++) {
    const d = today - i * 3;
    s.days[String(d)] = { done: 2, xp: 30, missed: 0, crash: false, mood: null, notes: [], log: [{ n: 'x', c: 'training', x: 15 }, { n: 'y', c: 'training', x: 15 }], photos: 0, ts: 1 };
  }
  for (let i = 0; i < 3; i++) {
    const d = today - 200 - i * 4;
    s.days[String(d)] = { done: 1, xp: 10, missed: 0, crash: false, mood: null, notes: [], log: [{ n: 'p', c: 'reading', x: 10 }], photos: 0, ts: 1 };
  }
  for (let i = 0; i < 5; i++) {
    const d = today - 380 - i * 4;
    s.days[String(d)] = { done: 1, xp: 10, missed: 0, crash: false, mood: null, notes: [], log: [{ n: 'o', c: 'reading', x: 10 }], photos: 0, ts: 1 };
  }
  s.goals = [{ id: 'g1', title: 'Книга', cat: 'reading', target: 100, unit: 'стр', progress: 100, created: today - 60, deadline: today - 5, status: 'done', linked: false, doneAt: Date.now() - 10 * 86400000, updatedAt: 1 }];
  s.habits = [{ id: 'h1', emoji: '💧', name: 'Вода', history: {}, updatedAt: 1 }];
  for (let i = 0; i < 5; i++) {
    const x = new Date((today - i) * 86400000);
    s.habits[0].history[x.getUTCFullYear() + '-' + String(x.getUTCMonth() + 1).padStart(2, '0') + '-' + String(x.getUTCDate()).padStart(2, '0')] = true;
  }
  setState(s);
  return s;
}

test('индекс: старт/финиш/дельта по серии', () => {
  const r = computeInsights(mk(), 365);
  assert.equal(r.index.start, 1000);
  assert.equal(r.index.end, 1210);
  assert.equal(Math.round(r.index.deltaPct), 21);
  assert.ok(r.index.months.length >= 12);
});

test('категории: текущее/прошлое/дельта/доля', () => {
  const r = computeInsights(mk(), 365);
  const tr = r.categories.find((c) => c.cat === 'training');
  const rd = r.categories.find((c) => c.cat === 'reading');
  assert.equal(tr.cur, 20);
  assert.equal(rd.cur, 3);
  assert.equal(rd.prev, 5);
  assert.ok(rd.deltaPct < -20);
  assert.equal(tr.share + rd.share, 100);
});

test('снижение детектится с объяснением', () => {
  const r = computeInsights(mk(), 365);
  const d = r.declines.find((x) => x.cat === 'reading');
  assert.ok(d);
  assert.ok(d.reason[0].length > 10);
});

test('продуктивные дни и средний разрыв', () => {
  const r = computeInsights(mk(), 365);
  assert.equal(r.productive.days, 13);
  assert.equal(r.productive.pct, Math.round((13 / 365) * 100));
  assert.ok(r.productive.avgGap >= 1);
});

test('привычки: самая длинная серия и текущая', () => {
  const r = computeInsights(mk(), 365);
  assert.equal(r.habits[0].longest, 5);
  assert.equal(r.habits[0].current, 5);
});

test('цели: закрытая попадает в влияние с заметкой', () => {
  const r = computeInsights(mk(), 365);
  assert.equal(r.goals[0].id, 'g1');
  assert.equal(r.goals[0].score, 40);
});

test('сравнение периодов и тренд', () => {
  const r = computeInsights(mk(), 365);
  assert.ok(r.compare.tasksPct > 10);
  assert.equal(r.compare.trend, 'up');
});

test('нарратив: минимум 5 объяснений, обе локали непустые', () => {
  const r = computeInsights(mk(), 365);
  assert.ok(r.narrative.length >= 5);
  for (const [ru, en] of r.narrative) {
    assert.ok(ru.length > 20 && en.length > 20);
  }
});
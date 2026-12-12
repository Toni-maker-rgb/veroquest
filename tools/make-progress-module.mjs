import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/progress/types.ts': `export type ProgressEntityType = 'task' | 'habit' | 'quest' | 'achievement';
export type ProgressEventType = 'award' | 'reversal';

export interface ProgressEvent {
  id: string;
  profileId: string;
  entityType: ProgressEntityType;
  entityId: string;
  eventType: ProgressEventType;
  points: number;
  occurredAt: string;
  idempotencyKey: string;
  reversalOf?: string;
}

export interface LevelProgress {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

export type IndexDayKind = 'start' | 'gain' | 'miss' | 'freeze' | 'pending';

export interface IndexPoint { date: string; value: number; delta: number; kind: IndexDayKind }

export interface IndexResult { value: number; series: IndexPoint[]; algorithmVersion: number }

export interface ActivityStreak { current: number; best: number }

export interface PeriodTotals { from: string; to: string; points: number; events: number; activeDays: number }
`,
  'src/domain/progress/xp.ts': `import type { LevelProgress } from './types';

export const XP_ALGORITHM_VERSION = 1;
export const MAX_LEVEL = 999;

export function xpToNext(level: number): number {
  return 100 + 50 * (level - 1);
}

export function cumulativeXp(level: number): number {
  return 25 * (level - 1) * (level + 2);
}

export function levelFromXp(totalXp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && totalXp >= cumulativeXp(l + 1)) l++;
  return l;
}

export function levelProgress(totalXp: number): LevelProgress {
  const level = levelFromXp(totalXp);
  const base = cumulativeXp(level);
  const need = xpToNext(level);
  const cur = Math.max(0, totalXp - base);
  return {
    level,
    currentXp: cur,
    nextLevelXp: need,
    progressPercent: Math.min(100, Math.round((cur / need) * 100))
  };
}
`,
  'src/domain/progress/events.ts': `import type { PeriodTotals, ProgressEvent } from './types';
import { localDateInZone } from '../../shared/utils/time';

export function applyAward(events: ProgressEvent[], ev: ProgressEvent): { events: ProgressEvent[]; accepted: boolean } {
  if (ev.eventType !== 'award') return { events, accepted: false };
  if (!ev.idempotencyKey || !Number.isInteger(ev.points) || ev.points <= 0) return { events, accepted: false };
  if (events.some((e) => e.idempotencyKey === ev.idempotencyKey)) return { events, accepted: false };
  return { events: [...events, ev], accepted: true };
}

export function reverseAward(
  events: ProgressEvent[], originalId: string, reversalId: string, nowISO: string
): { events: ProgressEvent[]; accepted: boolean; reversal?: ProgressEvent } {
  const orig = events.find((e) => e.id === originalId && e.eventType === 'award');
  if (!orig) return { events, accepted: false };
  const key = 'reversal:' + originalId;
  if (events.some((e) => e.idempotencyKey === key)) return { events, accepted: false };
  const rev: ProgressEvent = {
    id: reversalId, profileId: orig.profileId, entityType: orig.entityType, entityId: orig.entityId,
    eventType: 'reversal', points: -orig.points, occurredAt: nowISO,
    idempotencyKey: key, reversalOf: originalId
  };
  return { events: [...events, rev], accepted: true, reversal: rev };
}

export function totalXp(events: ProgressEvent[]): number {
  return events.reduce((a, e) => a + e.points, 0);
}

export function netEvents(events: ProgressEvent[]): ProgressEvent[] {
  const reversed = new Set(events.filter((e) => e.reversalOf).map((e) => e.reversalOf));
  return events.filter((e) => e.eventType === 'award' && !reversed.has(e.id));
}

export function totalsByDay(events: ProgressEvent[], timeZone: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of netEvents(events)) {
    const d = localDateInZone(e.occurredAt, timeZone);
    m.set(d, (m.get(d) || 0) + e.points);
  }
  return m;
}

export function periodTotals(events: ProgressEvent[], from: string, to: string, timeZone: string): PeriodTotals {
  const net = netEvents(events);
  let points = 0, count = 0;
  const days = new Set<string>();
  for (const e of net) {
    const d = localDateInZone(e.occurredAt, timeZone);
    if (d >= from && d <= to) { points += e.points; count++; days.add(d); }
  }
  return { from, to, points, events: count, activeDays: days.size };
}
`,
  'src/domain/progress/streak.ts': `import type { ActivityStreak, ProgressEvent } from './types';
import { netEvents } from './events';
import { addDays, dayDiff } from '../../shared/utils/date';
import { localDateInZone } from '../../shared/utils/time';

export const STREAK_ALGORITHM_VERSION = 1;
const MAX_LOOKBACK = 3660;

export function activityStreak(
  events: ProgressEvent[], today: string, timeZone: string, freezes: string[] = []
): ActivityStreak {
  const active = new Set(netEvents(events).map((e) => localDateInZone(e.occurredAt, timeZone)));
  const frozen = new Set(freezes);
  let d = today;
  if (!active.has(d) && !frozen.has(d)) d = addDays(d, -1);
  let current = 0;
  for (let i = 0; i < MAX_LOOKBACK; i++) {
    if (active.has(d)) current++;
    else if (!frozen.has(d)) break;
    d = addDays(d, -1);
  }
  const days = [...new Set([...active, ...frozen])].sort();
  let run = 0, best = 0, prev = '';
  for (const day of days) {
    if (prev === '' || dayDiff(prev, day) !== 1) run = 0;
    if (active.has(day)) { run++; if (run > best) best = run; }
    prev = day;
  }
  return { current, best: Math.max(best, current) };
}
`,
  'src/domain/progress/index-engine.ts': `import type { IndexPoint, IndexResult, ProgressEvent } from './types';
import { netEvents } from './events';
import { addDays } from '../../shared/utils/date';
import { localDateInZone } from '../../shared/utils/time';

export const INDEX_ALGORITHM_VERSION = 1;
export const INDEX_START = 1000;
export const INDEX_MIN = 100;
export const INDEX_MAX = 1000000000;
export const INDEX_MISS_FACTOR = 0.94;
const MAX_DAYS = 3660;

export function computeIndex(
  events: ProgressEvent[], startDate: string, today: string, timeZone: string, freezes: string[] = []
): IndexResult {
  const byDay = new Map<string, number>();
  for (const e of netEvents(events)) {
    const d = localDateInZone(e.occurredAt, timeZone);
    byDay.set(d, (byDay.get(d) || 0) + e.points);
  }
  const frozen = new Set(freezes);
  let value = INDEX_START;
  const series: IndexPoint[] = [{ date: startDate, value, delta: 0, kind: 'start' }];
  let d = startDate;
  for (let i = 0; i < MAX_DAYS && d <= today; i++) {
    const net = byDay.get(d) || 0;
    let kind: IndexPoint['kind'];
    let delta = 0;
    if (net > 0) {
      const next = Math.min(INDEX_MAX, value + net);
      delta = next - value; value = next; kind = 'gain';
    } else if (frozen.has(d)) {
      kind = 'freeze';
    } else if (d === today) {
      kind = 'pending';
    } else {
      const next = Math.max(INDEX_MIN, Math.round(value * INDEX_MISS_FACTOR));
      delta = next - value; value = next; kind = 'miss';
    }
    series.push({ date: d, value, delta, kind });
    d = addDays(d, 1);
  }
  return { value, series, algorithmVersion: INDEX_ALGORITHM_VERSION };
}
`,
  'tests/unit/domain/progress.test.ts': `import { describe, expect, it } from 'vitest';
import { applyAward, netEvents, periodTotals, reverseAward, totalXp, totalsByDay } from '../../../src/domain/progress/events';
import { cumulativeXp, levelFromXp, levelProgress, XP_ALGORITHM_VERSION, xpToNext } from '../../../src/domain/progress/xp';
import { activityStreak, STREAK_ALGORITHM_VERSION } from '../../../src/domain/progress/streak';
import { computeIndex, INDEX_ALGORITHM_VERSION, INDEX_MIN } from '../../../src/domain/progress/index-engine';
import type { ProgressEvent } from '../../../src/domain/progress/types';

const TZ = 'UTC';
const award = (id: string, key: string, points: number, iso: string): ProgressEvent => ({
  id, profileId: 'p1', entityType: 'task', entityId: 't1',
  eventType: 'award', points, occurredAt: iso, idempotencyKey: key
});

describe('domain/progress', () => {
  it('идемпотентность: повторный ключ не меняет баланс', () => {
    const a = applyAward([], award('e1', 'k1', 50, '2026-12-10T08:00:00Z'));
    expect(a.accepted).toBe(true);
    const b = applyAward(a.events, award('e2', 'k1', 50, '2026-12-10T09:00:00Z'));
    expect(b.accepted).toBe(false);
    expect(totalXp(b.events)).toBe(50);
  });

  it('невалидные начисления отклоняются', () => {
    expect(applyAward([], award('e', 'k', 0, '2026-12-10T08:00:00Z')).accepted).toBe(false);
    expect(applyAward([], award('e', 'k', -5, '2026-12-10T08:00:00Z')).accepted).toBe(false);
    expect(applyAward([], award('e', '', 5, '2026-12-10T08:00:00Z')).accepted).toBe(false);
    expect(applyAward([], { ...award('e', 'k', 5, '2026-12-10T08:00:00Z'), points: 1.5 }).accepted).toBe(false);
  });

  it('отмена возвращает ровно начисленное, повторная отмена — no-op', () => {
    const a = applyAward([], award('e1', 'k1', 80, '2026-12-10T08:00:00Z'));
    const r = reverseAward(a.events, 'e1', 'r1', '2026-12-11T08:00:00Z');
    expect(r.accepted).toBe(true);
    expect(totalXp(r.events)).toBe(0);
    expect(netEvents(r.events).length).toBe(0);
    const again = reverseAward(r.events, 'e1', 'r2', '2026-12-11T09:00:00Z');
    expect(again.accepted).toBe(false);
    expect(reverseAward(a.events, 'unknown', 'r3', '2026-12-11T08:00:00Z').accepted).toBe(false);
  });

  it('уровни: пороги и LevelProgress', () => {
    expect(levelProgress(0)).toEqual({ level: 1, currentXp: 0, nextLevelXp: 100, progressPercent: 0 });
    expect(levelFromXp(100)).toBe(2);
    expect(levelProgress(150)).toEqual({ level: 2, currentXp: 50, nextLevelXp: 150, progressPercent: 33 });
    expect(levelFromXp(250)).toBe(3);
    expect(cumulativeXp(3)).toBe(250);
  });

  it('формула монотонна и версионирована', () => {
    for (let l = 1; l < 50; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
    expect(XP_ALGORITHM_VERSION).toBe(1);
    expect(STREAK_ALGORITHM_VERSION).toBe(1);
    expect(INDEX_ALGORITHM_VERSION).toBe(1);
  });

  it('периодные итоги учитывают часовой пояс', () => {
    const evs = applyAward([], award('e1', 'k1', 40, '2026-12-10T23:30:00Z')).events;
    expect(periodTotals(evs, '2026-12-11', '2026-12-11', 'Europe/Moscow').points).toBe(40);
    expect(periodTotals(evs, '2026-12-11', '2026-12-11', 'UTC').points).toBe(0);
    expect(totalsByDay(evs, 'Europe/Moscow').get('2026-12-11')).toBe(40);
  });

  it('глобальная серия: сегодня без событий не рвёт, best считается', () => {
    let evs: ProgressEvent[] = [];
    evs = applyAward(evs, award('a', 'ka', 10, '2026-12-08T08:00:00Z')).events;
    evs = applyAward(evs, award('b', 'kb', 10, '2026-12-09T08:00:00Z')).events;
    evs = applyAward(evs, award('c', 'kc', 10, '2026-12-10T08:00:00Z')).events;
    const st = activityStreak(evs, '2026-12-11', TZ);
    expect(st.current).toBe(3);
    expect(st.best).toBe(3);
  });

  it('заморозка продолжает серию, но не увеличивает её', () => {
    let evs: ProgressEvent[] = [];
    evs = applyAward(evs, award('a', 'ka', 10, '2026-12-08T08:00:00Z')).events;
    evs = applyAward(evs, award('b', 'kb', 10, '2026-12-10T08:00:00Z')).events;
    const st = activityStreak(evs, '2026-12-10', TZ, ['2026-12-09']);
    expect(st.current).toBe(2);
    expect(st.best).toBe(2);
  });

  it('отмена начисления пересчитывает серию', () => {
    let evs = applyAward([], award('a', 'ka', 10, '2026-12-09T08:00:00Z')).events;
    evs = applyAward(evs, award('b', 'kb', 10, '2026-12-10T08:00:00Z')).events;
    const before = activityStreak(evs, '2026-12-10', TZ);
    const rev = reverseAward(evs, 'b', 'r1', '2026-12-10T12:00:00Z');
    const after = activityStreak(rev.events, '2026-12-10', TZ);
    expect(before.current).toBe(2);
    expect(after.current).toBe(1);
  });

  it('индекс детерминирован', () => {
    const evs = applyAward([], award('a', 'ka', 50, '2026-12-10T08:00:00Z')).events;
    const r1 = computeIndex(evs, '2026-12-08', '2026-12-10', TZ);
    const r2 = computeIndex(evs, '2026-12-08', '2026-12-10', TZ);
    expect(r1).toEqual(r2);
    expect(r1.algorithmVersion).toBe(1);
  });

  it('индекс: пропуски роняют на 6%, пол не ниже минимума', () => {
    const r = computeIndex([], '2026-12-01', '2026-12-04', TZ);
    expect(r.series[1].kind).toBe('miss');
    expect(r.value).toBe(831);
    const long = computeIndex([], '2026-01-01', '2026-12-01', TZ);
    expect(long.value).toBeGreaterThanOrEqual(INDEX_MIN);
  });

  it('индекс: сегодня pending, заморозка нейтральна, рост прибавляет net', () => {
    const evs = applyAward([], award('a', 'ka', 50, '2026-12-10T08:00:00Z')).events;
    const r = computeIndex(evs, '2026-12-09', '2026-12-10', TZ, ['2026-12-09']);
    expect(r.series[1].kind).toBe('freeze');
    expect(r.series[2].kind).toBe('gain');
    expect(r.value).toBe(1050);
    const empty = computeIndex([], '2026-12-10', '2026-12-10', TZ);
    expect(empty.series[1].kind).toBe('pending');
    expect(empty.value).toBe(1000);
  });

  it('индекс: события до startDate не учитываются', () => {
    const evs = applyAward([], award('a', 'ka', 500, '2026-12-01T08:00:00Z')).events;
    const r = computeIndex(evs, '2026-12-05', '2026-12-05', TZ);
    expect(r.value).toBe(1000);
    expect(r.series[1].kind).toBe('pending');
  });

  it('серия и индекс не начисляют дважды за один день', () => {
    let evs = applyAward([], award('a', 'ka', 10, '2026-12-10T08:00:00Z')).events;
    evs = applyAward(evs, award('b', 'ka', 10, '2026-12-10T09:00:00Z')).events;
    expect(activityStreak(evs, '2026-12-10', TZ).current).toBe(1);
    expect(computeIndex(evs, '2026-12-10', '2026-12-10', TZ).value).toBe(1010);
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/progress создан: 5 файлов + тест.');
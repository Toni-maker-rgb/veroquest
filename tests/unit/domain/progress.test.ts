import { describe, expect, it } from 'vitest';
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

  it('ключ остаётся занятым навсегда; новое начисление требует нового ключа', () => {
    const a = applyAward([], award('e1', 'k1', 30, '2026-12-10T08:00:00Z'));
    const r = reverseAward(a.events, 'e1', 'r1', '2026-12-10T09:00:00Z');
    expect(totalXp(r.events)).toBe(0);
    const same = applyAward(r.events, award('e2', 'k1', 30, '2026-12-10T10:00:00Z'));
    expect(same.accepted).toBe(false);
    expect(totalXp(same.events)).toBe(0);
    const next = applyAward(r.events, award('e3', 'k1#2', 30, '2026-12-10T10:00:00Z'));
    expect(next.accepted).toBe(true);
    expect(totalXp(next.events)).toBe(30);
  });
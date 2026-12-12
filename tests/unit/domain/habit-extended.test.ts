import { describe, expect, it } from 'vitest';
import {
  addCompletion, archiveHabit, closeDay, createHabit, habitStreak, habitStreakAt,
  habitStats, pauseHabit, resumeHabit, skipDay, upcomingDays
} from '../../../src/domain/habit/habit';
import { localDateInZone } from '../../../src/shared/utils/time';
import type { Habit, HabitLog } from '../../../src/domain/habit/types';

const NOW = '2026-12-01T08:00:00.000Z';
const MWF: Habit['frequency'] = { kind: 'weekdays', days: [1, 3, 5] };
const mk = (freq: Habit['frequency'] = MWF): Habit =>
  createHabit('h1', 'p1', { title: 'Вода', frequency: freq }, NOW);
const done = (h: Habit, date: string): HabitLog =>
  ({ id: 'l' + date, profileId: 'p1', habitId: h.id, localDate: date, status: 'completed', completedAt: NOW });

describe('domain/habit v2', () => {
  it('пауза замораживает серию, но не рвёт её', () => {
    let h = mk();
    h = pauseHabit(h, '2026-12-11', NOW);
    h = resumeHabit(h, '2026-12-14', NOW);
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09'), done(h, '2026-12-14')];
    expect(habitStreak(logs, h, '2026-12-16').current).toBe(3);
  });

  it('пауза блокирует отметки, resume возвращает право отмечать', () => {
    let h = pauseHabit(mk(), '2026-12-11', NOW);
    expect(addCompletion([], h, '2026-12-11', NOW, 'a').added).toBe(false);
    expect(closeDay([], h, '2026-12-11', 'x').added).toBe(false);
    expect(skipDay([], h, '2026-12-11', 'x').added).toBe(false);
    h = resumeHabit(h, '2026-12-14', NOW);
    expect(addCompletion([], h, '2026-12-14', NOW, 'a').added).toBe(true);
    expect(addCompletion([], h, '2026-12-11', NOW, 'b').added).toBe(false);
  });

  it('повторная пауза идемпотентна, resume без паузы — no-op', () => {
    const h = pauseHabit(mk(), '2026-12-11', NOW);
    expect(pauseHabit(h, '2026-12-12', NOW)).toBe(h);
    const plain = mk();
    expect(resumeHabit(plain, '2026-12-12', NOW)).toBe(plain);
  });

  it('архив замораживает серию и сохраняет историю', () => {
    const h = mk();
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09')];
    const archived = archiveHabit(h, '2026-12-10T00:00:00.000Z');
    const st = habitStreak(logs, archived, '2026-12-16');
    expect(st.current).toBe(2);
    expect(st.best).toBe(2);
    expect(logs.length).toBe(2);
  });

  it('upcomingDays: ближайшие запланированные дни без закрытой нормы', () => {
    const h = mk();
    expect(upcomingDays([], h, '2026-12-09', 3)).toEqual(['2026-12-09', '2026-12-11', '2026-12-14']);
    const logs = [done(h, '2026-12-09')];
    expect(upcomingDays(logs, h, '2026-12-09', 3)).toEqual(['2026-12-11', '2026-12-14', '2026-12-16']);
  });

  it('upcomingDays пропускает паузу и пуст после архива', () => {
    let h = pauseHabit(mk(), '2026-12-11', NOW);
    h = resumeHabit(h, '2026-12-14', NOW);
    const logs = [done(h, '2026-12-09')];
    expect(upcomingDays(logs, h, '2026-12-09', 2)).toEqual(['2026-12-14', '2026-12-16']);
    expect(upcomingDays(logs, archiveHabit(h, NOW), '2026-12-09', 2)).toEqual([]);
  });

  it('timesPerWeek: полностью paused неделя нейтральна', () => {
    let h = mk({ kind: 'timesPerWeek', times: 2 });
    h = pauseHabit(h, '2026-12-14', NOW);
    h = resumeHabit(h, '2026-12-21', NOW);
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-08'), done(h, '2026-12-21'), done(h, '2026-12-22')];
    const st = habitStreak(logs, h, '2026-12-23');
    expect(st.current).toBe(2);
    expect(st.best).toBe(2);
  });

  it('часовой пояс меняет только якорь сегодня, история не переписывается', () => {
    const h = mk();
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09')];
    const snapshot = JSON.stringify(logs);
    const nowISO = '2026-12-11T23:30:00.000Z';
    expect(localDateInZone(nowISO, 'Europe/Moscow')).toBe('2026-12-12');
    expect(localDateInZone(nowISO, 'America/New_York')).toBe('2026-12-11');
    expect(habitStreakAt(logs, h, nowISO, 'Europe/Moscow').current).toBe(0);
    expect(habitStreakAt(logs, h, nowISO, 'America/New_York').current).toBe(2);
    expect(JSON.stringify(logs)).toBe(snapshot);
  });

  it('невалидная таймзона отклоняется', () => {
    expect(() => localDateInZone('2026-12-11T23:30:00.000Z', 'Mars/Olympus')).toThrow();
  });

  it('статистика исключает нейтральные дни из scheduled', () => {
    let h = pauseHabit(mk(), '2026-12-11', NOW);
    h = resumeHabit(h, '2026-12-14', NOW);
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09')];
    const st = habitStats(logs, h, '2026-12-07', '2026-12-13');
    expect(st.scheduled).toBe(2);
    expect(st.rate).toBe(1);
  });
});

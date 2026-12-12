import { describe, expect, it } from 'vitest';
import {
  addCompletion, addDays, archiveHabit, closeDay, completionsOn, createHabit,
  habitStreak, habitStats, isScheduledOn, skipDay, undoCompletion, weekdayOf
} from '../../../src/domain/habit/habit';
import type { Habit, HabitLog } from '../../../src/domain/habit/types';

const NOW = '2026-12-01T08:00:00.000Z';
const MWF: Habit['frequency'] = { kind: 'weekdays', days: [1, 3, 5] };

function mk(freq: Habit['frequency'] = MWF, target = 1): Habit {
  return createHabit('h1', 'p1', { title: 'Вода', frequency: freq, targetPerDay: target }, NOW);
}
function done(habit: Habit, date: string, i = 0): HabitLog {
  return { id: 'l' + date + i, profileId: 'p1', habitId: habit.id, localDate: date, status: 'completed', completedAt: NOW };
}

describe('domain/habit', () => {
  it('валидация создания', () => {
    expect(() => createHabit('h', 'p', { title: '  ', frequency: { kind: 'daily' } }, NOW)).toThrow();
    expect(() => createHabit('h', 'p', { title: 'x', frequency: { kind: 'weekdays', days: [] } }, NOW)).toThrow();
    expect(() => createHabit('h', 'p', { title: 'x', frequency: { kind: 'timesPerWeek', times: 0 } }, NOW)).toThrow();
    expect(() => createHabit('h', 'p', { title: 'x', frequency: { kind: 'daily' }, targetPerDay: 11 }, NOW)).toThrow();
  });

  it('расписание и дни недели считаются по UTC от localDate', () => {
    expect(weekdayOf('2026-12-09')).toBe(3);
    expect(isScheduledOn(MWF, '2026-12-09')).toBe(true);
    expect(isScheduledOn(MWF, '2026-12-08')).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('несколько выполнений в день по targetPerDay, идемпотентно сверх лимита', () => {
    const h = mk({ kind: 'daily' }, 2);
    let logs: HabitLog[] = [];
    logs = addCompletion(logs, h, '2026-12-09', NOW, 'a').logs;
    logs = addCompletion(logs, h, '2026-12-09', NOW, 'b').logs;
    const third = addCompletion(logs, h, '2026-12-09', NOW, 'c');
    expect(third.added).toBe(false);
    expect(completionsOn(logs, h.id, '2026-12-09')).toBe(2);
  });

  it('отмена убирает отметку и не оставляет следа', () => {
    const h = mk();
    let logs = addCompletion([], h, '2026-12-09', NOW, 'a').logs;
    logs = undoCompletion(logs, h.id, '2026-12-09');
    expect(logs.length).toBe(0);
    expect(habitStreak(logs, h, '2026-12-09').current).toBe(0);
  });

  it('серия по расписанию M/W/F, провал рвёт', () => {
    const h = mk();
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09'), done(h, '2026-12-11'), done(h, '2026-12-14')];
    expect(habitStreak(logs, h, '2026-12-16').current).toBe(4);
    // провал на запланированном дне БЕЗ выполнения рвёт серию
    const withMiss = [
      done(h, '2026-12-07'), done(h, '2026-12-09'),
      { id: 'm', profileId: 'p1', habitId: h.id, localDate: '2026-12-11', status: 'missed' } as HabitLog,
      done(h, '2026-12-14')
    ];
    const st = habitStreak(withMiss, h, '2026-12-16');
    expect(st.current).toBe(1);
    expect(st.best).toBe(2);
  });

  it('инвариант: completed побеждает missed в один день (конфликт импорта)', () => {
    const h = mk();
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09'), done(h, '2026-12-11'), done(h, '2026-12-14')];
    const both = [...logs, { id: 'm2', profileId: 'p1', habitId: h.id, localDate: '2026-12-09', status: 'missed' } as HabitLog];
    expect(habitStreak(both, h, '2026-12-16').current).toBe(4);
  });

  it('skipped — пауза: не рвёт и не увеличивает серию', () => {
    const h = mk();
    const logs = [
      done(h, '2026-12-07'),
      { id: 's', profileId: 'p1', habitId: h.id, localDate: '2026-12-09', status: 'skipped' } as HabitLog,
      done(h, '2026-12-11'), done(h, '2026-12-14')
    ];
    expect(habitStreak(logs, h, '2026-12-16').current).toBe(3);
  });

  it('timesPerWeek: серия по неделям, текущая неделя не рвёт до выполнения нормы', () => {
    const h = mk({ kind: 'timesPerWeek', times: 2 });
    const logs = [
      done(h, '2026-12-07'), done(h, '2026-12-08'),
      done(h, '2026-12-14'), done(h, '2026-12-15')
    ];
    expect(habitStreak(logs, h, '2026-12-16').current).toBe(2);
    const partial = [done(h, '2026-12-07'), done(h, '2026-12-08'), done(h, '2026-12-14')];
    expect(habitStreak(partial, h, '2026-12-16').current).toBe(1);
  });

  it('closeDay ставит missed только запланированный пустой день', () => {
    const h = mk();
    expect(closeDay([], h, '2026-12-08', 'x').added).toBe(false);
    expect(closeDay([], h, '2026-12-09', 'x').added).toBe(true);
    const withDone = addCompletion([], h, '2026-12-09', NOW, 'a').logs;
    expect(closeDay(withDone, h, '2026-12-09', 'x').added).toBe(false);
  });

  it('skipDay только запланированный пустой день', () => {
    const h = mk();
    expect(skipDay([], h, '2026-12-08', 'x').added).toBe(false);
    expect(skipDay([], h, '2026-12-09', 'x').added).toBe(true);
  });

  it('архив блокирует новые отметки, история сохраняется', () => {
    const h = mk();
    const logs = addCompletion([], h, '2026-12-09', NOW, 'a').logs;
    const archived = archiveHabit(h, NOW);
    expect(addCompletion(logs, archived, '2026-12-11', NOW, 'b').added).toBe(false);
    expect(logs.length).toBe(1);
  });

  it('статистика и rate по расписанию', () => {
    const h = mk();
    const logs = [done(h, '2026-12-07'), done(h, '2026-12-09')];
    const st = habitStats(logs, h, '2026-12-07', '2026-12-13');
    expect(st.scheduled).toBe(3);
    expect(st.completed).toBe(2);
    expect(Math.round(st.rate * 100)).toBe(67);
  });
});

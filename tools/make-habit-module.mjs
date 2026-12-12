import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/habit/types.ts': `export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type HabitFrequency =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: Weekday[] }
  | { kind: 'timesPerWeek'; times: number };

export type HabitLogStatus = 'completed' | 'skipped' | 'missed';

export interface Habit {
  id: string;
  profileId: string;
  title: string;
  description?: string;
  frequency: HabitFrequency;
  categoryId?: string;
  targetPerDay: number;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface HabitLog {
  id: string;
  profileId: string;
  habitId: string;
  localDate: string;
  status: HabitLogStatus;
  completedAt?: string;
  note?: string;
}

export interface HabitDraft {
  title: string;
  description?: string;
  frequency: HabitFrequency;
  categoryId?: string;
  targetPerDay?: number;
}

export interface HabitStreak { current: number; best: number }

export interface HabitStats {
  completed: number;
  skipped: number;
  missed: number;
  scheduled: number;
  rate: number;
}
`,
  'src/domain/habit/habit.ts': `import type { Habit, HabitDraft, HabitFrequency, HabitLog, HabitStats, HabitStreak, Weekday } from './types';

const DATE_RE = /^\\d{4}-\\d{2}-\\d{2}$/;
const MAX_DAYS = 3660;

export function isLocalDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function addDays(localDate: string, n: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(localDate: string): Weekday {
  const [y, m, d] = localDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday;
}

export function mondayOf(localDate: string): string {
  return addDays(localDate, -((weekdayOf(localDate) + 6) % 7));
}

export function isScheduledOn(f: HabitFrequency, localDate: string): boolean {
  if (f.kind === 'daily') return true;
  if (f.kind === 'weekdays') return f.days.includes(weekdayOf(localDate));
  return true;
}

function validFrequency(f: HabitFrequency): boolean {
  if (f.kind === 'daily') return true;
  if (f.kind === 'weekdays') {
    return f.days.length > 0 &&
      f.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
      new Set(f.days).size === f.days.length;
  }
  return Number.isInteger(f.times) && f.times >= 1 && f.times <= 7;
}

export function createHabit(id: string, profileId: string, draft: HabitDraft, nowISO: string): Habit {
  if (!draft.title.trim()) throw new Error('Habit title is required');
  if (!validFrequency(draft.frequency)) throw new Error('Invalid habit frequency');
  const target = draft.targetPerDay ?? 1;
  if (!Number.isInteger(target) || target < 1 || target > 10) throw new Error('targetPerDay must be 1..10');
  return {
    id,
    profileId,
    title: draft.title.trim(),
    description: draft.description,
    frequency: draft.frequency,
    categoryId: draft.categoryId,
    targetPerDay: target,
    createdAt: nowISO,
    updatedAt: nowISO
  };
}

export function archiveHabit(habit: Habit, nowISO: string): Habit {
  return { ...habit, archivedAt: nowISO, updatedAt: nowISO };
}

function logsOn(logs: HabitLog[], habitId: string, localDate: string): HabitLog[] {
  return logs.filter((l) => l.habitId === habitId && l.localDate === localDate);
}

export function completionsOn(logs: HabitLog[], habitId: string, localDate: string): number {
  return logsOn(logs, habitId, localDate).filter((l) => l.status === 'completed').length;
}

function dayState(logs: HabitLog[], habitId: string, localDate: string): 'completed' | 'skipped' | 'missed' | 'empty' {
  const ls = logsOn(logs, habitId, localDate);
  if (ls.some((l) => l.status === 'completed')) return 'completed';
  if (ls.some((l) => l.status === 'skipped')) return 'skipped';
  if (ls.some((l) => l.status === 'missed')) return 'missed';
  return 'empty';
}

export function addCompletion(
  logs: HabitLog[], habit: Habit, localDate: string, nowISO: string, logId: string
): { logs: HabitLog[]; added: boolean } {
  if (habit.archivedAt) return { logs, added: false };
  if (!isLocalDate(localDate)) return { logs, added: false };
  if (completionsOn(logs, habit.id, localDate) >= habit.targetPerDay) return { logs, added: false };
  const log: HabitLog = {
    id: logId, profileId: habit.profileId, habitId: habit.id,
    localDate, status: 'completed', completedAt: nowISO
  };
  return { logs: [...logs, log], added: true };
}

export function undoCompletion(logs: HabitLog[], habitId: string, localDate: string): HabitLog[] {
  let idx = -1;
  for (let i = logs.length - 1; i >= 0; i--) {
    if (logs[i].habitId === habitId && logs[i].localDate === localDate && logs[i].status === 'completed') { idx = i; break; }
  }
  if (idx < 0) return logs;
  return [...logs.slice(0, idx), ...logs.slice(idx + 1)];
}

export function skipDay(logs: HabitLog[], habit: Habit, localDate: string, logId: string): { logs: HabitLog[]; added: boolean } {
  if (habit.archivedAt || !isScheduledOn(habit.frequency, localDate)) return { logs, added: false };
  if (dayState(logs, habit.id, localDate) !== 'empty') return { logs, added: false };
  return {
    logs: [...logs, { id: logId, profileId: habit.profileId, habitId: habit.id, localDate, status: 'skipped' }],
    added: true
  };
}

export function closeDay(logs: HabitLog[], habit: Habit, localDate: string, logId: string): { logs: HabitLog[]; added: boolean } {
  if (habit.archivedAt || !isScheduledOn(habit.frequency, localDate)) return { logs, added: false };
  if (dayState(logs, habit.id, localDate) !== 'empty') return { logs, added: false };
  return {
    logs: [...logs, { id: logId, profileId: habit.profileId, habitId: habit.id, localDate, status: 'missed' }],
    added: true
  };
}

function scheduledDays(habit: Habit, from: string, to: string): string[] {
  const out: string[] = [];
  let d = from;
  for (let i = 0; i < MAX_DAYS && d <= to; i++) {
    if (isScheduledOn(habit.frequency, d)) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

function weekCounts(logs: HabitLog[], habitId: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of logs) {
    if (l.habitId !== habitId || l.status !== 'completed') continue;
    const k = mondayOf(l.localDate);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

function weekList(from: string, to: string): string[] {
  const out: string[] = [];
  let d = mondayOf(from);
  const end = mondayOf(to);
  for (let i = 0; i < 530 && d <= end; i++) { out.push(d); d = addDays(d, 7); }
  return out;
}

export function habitStreak(logs: HabitLog[], habit: Habit, today: string): HabitStreak {
  const created = habit.createdAt.slice(0, 10);
  if (habit.frequency.kind === 'timesPerWeek') {
    const times = habit.frequency.times;
    const counts = weekCounts(logs, habit.id);
    const weeks = weekList(created, today);
    let i = weeks.length - 1;
    if (i >= 0 && (counts.get(weeks[i]) || 0) < times) i--;
    let current = 0;
    for (; i >= 0; i--) {
      if ((counts.get(weeks[i]) || 0) >= times) current++;
      else break;
    }
    let run = 0, best = 0;
    for (const w of weeks) {
      if ((counts.get(w) || 0) >= times) { run++; if (run > best) best = run; }
      else run = 0;
    }
    return { current, best: Math.max(best, current) };
  }
  const days = scheduledDays(habit, created, today);
  let i = days.length - 1;
  if (i >= 0 && days[i] === today && dayState(logs, habit.id, today) === 'empty') i--;
  let current = 0;
  for (; i >= 0; i--) {
    const st = dayState(logs, habit.id, days[i]);
    if (st === 'completed') current++;
    else if (st === 'skipped') continue;
    else break;
  }
  let run = 0, best = 0;
  for (const d of days) {
    const st = dayState(logs, habit.id, d);
    if (st === 'completed') { run++; if (run > best) best = run; }
    else if (st === 'skipped') continue;
    else run = 0;
  }
  return { current, best: Math.max(best, current) };
}

export function habitStats(logs: HabitLog[], habit: Habit, from: string, to: string): HabitStats {
  let scheduled = 0;
  let d = from;
  for (let i = 0; i < MAX_DAYS && d <= to; i++) {
    if (isScheduledOn(habit.frequency, d)) scheduled++;
    d = addDays(d, 1);
  }
  const inRange = logs.filter((l) => l.habitId === habit.id && l.localDate >= from && l.localDate <= to);
  const completed = inRange.filter((l) => l.status === 'completed').length;
  const skipped = inRange.filter((l) => l.status === 'skipped').length;
  const missed = inRange.filter((l) => l.status === 'missed').length;
  return {
    completed, skipped, missed, scheduled,
    rate: scheduled > 0 ? Math.min(1, completed / scheduled) : 0
  };
}
`,
  'tests/unit/domain/habit.test.ts': `import { describe, expect, it } from 'vitest';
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
    const withMiss = [...logs, { id: 'm', profileId: 'p1', habitId: h.id, localDate: '2026-12-09', status: 'missed' } as HabitLog];
    expect(habitStreak(withMiss, h, '2026-12-16').current).toBe(2);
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
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/habit создан: 3 файла.');
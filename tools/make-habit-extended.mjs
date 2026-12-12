import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/shared/utils/time.ts': `const cache = new Map<string, Intl.DateTimeFormat>();

export function localDateInZone(nowISO: string, timeZone: string): string {
  let fmt = cache.get(timeZone);
  if (!fmt) {
    try {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      throw new Error('Invalid time zone: ' + timeZone);
    }
    cache.set(timeZone, fmt);
  }
  const parts = fmt.formatToParts(new Date(nowISO));
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  return get('year') + '-' + get('month') + '-' + get('day');
}
`,
  'src/domain/habit/types.ts': `export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type HabitFrequency =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: Weekday[] }
  | { kind: 'timesPerWeek'; times: number };

export type HabitLogStatus = 'completed' | 'skipped' | 'missed';

export interface HabitPause { from: string; to?: string }

export interface Habit {
  id: string;
  profileId: string;
  title: string;
  description?: string;
  frequency: HabitFrequency;
  categoryId?: string;
  targetPerDay: number;
  pauses: HabitPause[];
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
import { localDateInZone } from '../../shared/utils/time';

const DATE_RE = /^\\d{4}-\\d{2}-\\d{2}$/;
const MAX_DAYS = 3660;
const FAR = '9999-12-31';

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
    id, profileId, title: draft.title.trim(), description: draft.description,
    frequency: draft.frequency, categoryId: draft.categoryId, targetPerDay: target,
    pauses: [], createdAt: nowISO, updatedAt: nowISO
  };
}

export function archiveHabit(habit: Habit, nowISO: string): Habit {
  return { ...habit, archivedAt: nowISO, updatedAt: nowISO };
}

export function isPausedOn(habit: Habit, localDate: string): boolean {
  return habit.pauses.some((p) => localDate >= p.from && localDate <= (p.to ?? FAR));
}

function isNeutral(habit: Habit, localDate: string): boolean {
  if (isPausedOn(habit, localDate)) return true;
  return !!habit.archivedAt && localDate >= habit.archivedAt.slice(0, 10);
}

export function pauseHabit(habit: Habit, localDate: string, nowISO: string): Habit {
  if (!isLocalDate(localDate)) throw new Error('Invalid localDate');
  if (habit.pauses.some((p) => !p.to)) return habit;
  return { ...habit, pauses: [...habit.pauses, { from: localDate }], updatedAt: nowISO };
}

export function resumeHabit(habit: Habit, localDate: string, nowISO: string): Habit {
  if (!isLocalDate(localDate)) throw new Error('Invalid localDate');
  const open = habit.pauses.findIndex((p) => !p.to);
  if (open < 0) return habit;
  const to = addDays(localDate, -1);
  const pauses = habit.pauses.map((p, i) => (i === open ? { ...p, to } : p));
  return { ...habit, pauses, updatedAt: nowISO };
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

function blocked(habit: Habit, localDate: string): boolean {
  return !!habit.archivedAt || isPausedOn(habit, localDate);
}

export function addCompletion(
  logs: HabitLog[], habit: Habit, localDate: string, nowISO: string, logId: string
): { logs: HabitLog[]; added: boolean } {
  if (blocked(habit, localDate) || !isLocalDate(localDate)) return { logs, added: false };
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
  if (blocked(habit, localDate) || !isScheduledOn(habit.frequency, localDate)) return { logs, added: false };
  if (dayState(logs, habit.id, localDate) !== 'empty') return { logs, added: false };
  return { logs: [...logs, { id: logId, profileId: habit.profileId, habitId: habit.id, localDate, status: 'skipped' }], added: true };
}

export function closeDay(logs: HabitLog[], habit: Habit, localDate: string, logId: string): { logs: HabitLog[]; added: boolean } {
  if (blocked(habit, localDate) || !isScheduledOn(habit.frequency, localDate)) return { logs, added: false };
  if (dayState(logs, habit.id, localDate) !== 'empty') return { logs, added: false };
  return { logs: [...logs, { id: logId, profileId: habit.profileId, habitId: habit.id, localDate, status: 'missed' }], added: true };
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

function weekNeutral(habit: Habit, monday: string): boolean {
  for (let i = 0; i < 7; i++) if (!isNeutral(habit, addDays(monday, i))) return false;
  return true;
}

export function habitStreak(logs: HabitLog[], habit: Habit, today: string): HabitStreak {
  const created = habit.createdAt.slice(0, 10);
  if (habit.frequency.kind === 'timesPerWeek') {
    const times = habit.frequency.times;
    const counts = weekCounts(logs, habit.id);
    const weeks = weekList(created, today);
    let i = weeks.length - 1;
    if (i >= 0 && weeks[i] === mondayOf(today) && (counts.get(weeks[i]) || 0) < times && !weekNeutral(habit, weeks[i])) i--;
    let current = 0;
    for (; i >= 0; i--) {
      if (weekNeutral(habit, weeks[i])) continue;
      if ((counts.get(weeks[i]) || 0) >= times) current++;
      else break;
    }
    let run = 0, best = 0;
    for (const w of weeks) {
      if (weekNeutral(habit, w)) continue;
      if ((counts.get(w) || 0) >= times) { run++; if (run > best) best = run; }
      else run = 0;
    }
    return { current, best: Math.max(best, current) };
  }
  const days = scheduledDays(habit, created, today);
  let i = days.length - 1;
  if (i >= 0 && days[i] === today && dayState(logs, habit.id, today) === 'empty' && !isNeutral(habit, today)) i--;
  let current = 0;
  for (; i >= 0; i--) {
    const st = dayState(logs, habit.id, days[i]);
    if (st === 'completed') current++;
    else if (st === 'skipped' || isNeutral(habit, days[i])) continue;
    else break;
  }
  let run = 0, best = 0;
  for (const d of days) {
    const st = dayState(logs, habit.id, d);
    if (st === 'completed') { run++; if (run > best) best = run; }
    else if (st === 'skipped' || isNeutral(habit, d)) continue;
    else run = 0;
  }
  return { current, best: Math.max(best, current) };
}

export function habitStreakAt(logs: HabitLog[], habit: Habit, nowISO: string, timeZone: string): HabitStreak {
  return habitStreak(logs, habit, localDateInZone(nowISO, timeZone));
}

export function habitStats(logs: HabitLog[], habit: Habit, from: string, to: string): HabitStats {
  let scheduled = 0;
  let d = from;
  for (let i = 0; i < MAX_DAYS && d <= to; i++) {
    if (isScheduledOn(habit.frequency, d) && !isNeutral(habit, d)) scheduled++;
    d = addDays(d, 1);
  }
  const inRange = logs.filter((l) => l.habitId === habit.id && l.localDate >= from && l.localDate <= to);
  const completed = inRange.filter((l) => l.status === 'completed').length;
  const skipped = inRange.filter((l) => l.status === 'skipped').length;
  const missed = inRange.filter((l) => l.status === 'missed').length;
  return { completed, skipped, missed, scheduled, rate: scheduled > 0 ? Math.min(1, completed / scheduled) : 0 };
}

export function upcomingDays(logs: HabitLog[], habit: Habit, from: string, count: number): string[] {
  if (habit.archivedAt || count < 1 || !isLocalDate(from)) return [];
  const out: string[] = [];
  let d = from;
  for (let i = 0; i < MAX_DAYS && out.length < count; i++) {
    if (isScheduledOn(habit.frequency, d) && !isNeutral(habit, d) &&
        completionsOn(logs, habit.id, d) < habit.targetPerDay) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}
`,
  'tests/unit/domain/habit-extended.test.ts': `import { describe, expect, it } from 'vitest';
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
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('domain/habit v2: 4 файла (types/habit перезаписаны, time.ts и extended-тесты новые).');
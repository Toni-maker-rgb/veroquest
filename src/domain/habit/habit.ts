import type { Habit, HabitDraft, HabitFrequency, HabitLog, HabitStats, HabitStreak, Weekday } from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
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

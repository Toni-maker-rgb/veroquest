import type {
  ActivityEntry, ActivityType, CalendarCell, DaySummary, MonthGrid, MonthRange, MonthSummary, WeekStart
} from './types';
import { addDays, isLocalDate, weekdayOf } from '../../shared/utils/date';

export function validateYearMonth(year: number, month: number): void {
  if (!Number.isInteger(year) || year < 1970 || year > 9999) throw new Error('Invalid year');
  if (!Number.isInteger(month) || month < 0 || month > 11) throw new Error('Invalid month');
}

export function daysInMonth(year: number, month: number): number {
  validateYearMonth(year, month);
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function firstDayOfMonth(year: number, month: number): string {
  validateYearMonth(year, month);
  const m = String(month + 1).padStart(2, '0');
  return year + '-' + m + '-01';
}

export function getMonthRange(year: number, month: number): MonthRange {
  validateYearMonth(year, month);
  const from = firstDayOfMonth(year, month);
  const total = daysInMonth(year, month);
  const to = addDays(from, total - 1);
  return { from, to };
}

export function buildMonthGrid(year: number, month: number, weekStartsOn: WeekStart, today: string): MonthGrid {
  validateYearMonth(year, month);
  if (weekStartsOn !== 0 && weekStartsOn !== 1) throw new Error('weekStartsOn must be 0 or 1');
  if (!isLocalDate(today)) throw new Error('Invalid today');

  const total = daysInMonth(year, month);
  const first = firstDayOfMonth(year, month);
  const firstWeekday = weekdayOf(first);
  const offset = (firstWeekday - weekStartsOn + 7) % 7;
  const totalCells = 42;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - offset;
    const date = addDays(first, dayOffset);
    const parts = date.split('-');
    const cellYear = Number(parts[0]);
    const cellMonth = Number(parts[1]) - 1;
    const isCurrentMonth = cellYear === year && cellMonth === month;

    cells.push({
      localDate: date,
      day: Number(parts[2]),
      isCurrentMonth,
      isToday: date === today,
      row: Math.floor(i / 7),
      col: i % 7,
    });
  }

  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < 6; w++) {
    weeks.push(cells.slice(w * 7, (w + 1) * 7));
  }

  return { year, month, weekStartsOn, cells, weeks, totalCells, daysInMonth: total };
}

export function getDaySummary(entries: ActivityEntry[], localDate: string): DaySummary {
  if (!isLocalDate(localDate)) throw new Error('Invalid localDate');
  const dayEntries = entries.filter((e) => e.localDate === localDate);
  const count = (t: ActivityType) => dayEntries.filter((e) => e.type === t).length;
  const tasks = count('task');
  const habits = count('habit');
  const quests = count('quest');
  const journalEntries = count('journal');
  const media = count('media');
  const total = dayEntries.length;
  return { localDate, tasks, habits, quests, journalEntries, media, total, hasActivity: total > 0 };
}

export function buildDaySummaries(entries: ActivityEntry[], year: number, month: number): Map<string, DaySummary> {
  validateYearMonth(year, month);
  const { from, to } = getMonthRange(year, month);
  const inRange = entries.filter((e) => isLocalDate(e.localDate) && e.localDate >= from && e.localDate <= to);
  const dates = [...new Set(inRange.map((e) => e.localDate))];
  const map = new Map<string, DaySummary>();
  for (const d of dates) {
    map.set(d, getDaySummary(inRange, d));
  }
  return map;
}

export function buildMonthSummary(entries: ActivityEntry[], year: number, month: number): MonthSummary {
  validateYearMonth(year, month);
  const { from, to } = getMonthRange(year, month);
  const inRange = entries.filter((e) => isLocalDate(e.localDate) && e.localDate >= from && e.localDate <= to);
  const count = (t: ActivityType) => inRange.filter((e) => e.type === t).length;
  const totalTasks = count('task');
  const totalHabits = count('habit');
  const totalQuests = count('quest');
  const totalJournalEntries = count('journal');
  const totalMedia = count('media');
  const totalActivities = inRange.length;
  const activeDays = new Set(inRange.map((e) => e.localDate)).size;
  return { year, month, totalTasks, totalHabits, totalQuests, totalJournalEntries, totalMedia, totalActivities, activeDays };
}

export function getActiveDates(entries: ActivityEntry[]): Set<string> {
  return new Set(entries.filter((e) => isLocalDate(e.localDate)).map((e) => e.localDate));
}
import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/calendar/types.ts': `export type WeekStart = 0 | 1;

export interface CalendarCell {
  localDate: string;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  row: number;
  col: number;
}

export interface MonthGrid {
  year: number;
  month: number;
  weekStartsOn: WeekStart;
  cells: CalendarCell[];
  weeks: CalendarCell[][];
  totalCells: number;
  daysInMonth: number;
}

export type ActivityType = 'task' | 'habit' | 'quest' | 'journal' | 'media';

export interface ActivityEntry {
  localDate: string;
  type: ActivityType;
}

export interface DaySummary {
  localDate: string;
  tasks: number;
  habits: number;
  quests: number;
  journalEntries: number;
  media: number;
  total: number;
  hasActivity: boolean;
}

export interface MonthSummary {
  year: number;
  month: number;
  totalTasks: number;
  totalHabits: number;
  totalQuests: number;
  totalJournalEntries: number;
  totalMedia: number;
  totalActivities: number;
  activeDays: number;
}

export interface MonthRange {
  from: string;
  to: string;
}`,

  'src/domain/calendar/calendar.ts': `import type {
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
}`,

  'tests/unit/domain/calendar.test.ts': `import { describe, expect, it } from 'vitest';
import type { ActivityEntry, WeekStart } from '../../../src/domain/calendar/types';
import {
  buildDaySummaries, buildMonthGrid, buildMonthSummary, daysInMonth,
  firstDayOfMonth, getActiveDates, getDaySummary, getMonthRange, validateYearMonth
} from '../../../src/domain/calendar/calendar';

describe('domain/calendar', () => {
  describe('validateYearMonth', () => {
    it('отклоняет невалидные значения', () => {
      expect(() => validateYearMonth(2026, -1)).toThrow();
      expect(() => validateYearMonth(2026, 12)).toThrow();
      expect(() => validateYearMonth(1969, 0)).toThrow();
      expect(() => validateYearMonth(10000, 0)).toThrow();
    });
  });

  describe('daysInMonth', () => {
    it('обычный год', () => {
      expect(daysInMonth(2026, 0)).toBe(31);
      expect(daysInMonth(2026, 1)).toBe(28);
      expect(daysInMonth(2026, 11)).toBe(31);
    });

    it('високосный год', () => {
      expect(daysInMonth(2028, 1)).toBe(29);
    });
  });

  describe('firstDayOfMonth', () => {
    it('корректная дата', () => {
      expect(firstDayOfMonth(2026, 0)).toBe('2026-01-01');
      expect(firstDayOfMonth(2026, 11)).toBe('2026-12-01');
    });
  });

  describe('getMonthRange', () => {
    it('корректный диапазон', () => {
      const range = getMonthRange(2026, 0);
      expect(range.from).toBe('2026-01-01');
      expect(range.to).toBe('2026-01-31');
    });

    it('високосный февраль', () => {
      const range = getMonthRange(2028, 1);
      expect(range.from).toBe('2028-02-01');
      expect(range.to).toBe('2028-02-29');
    });
  });

  describe('buildMonthGrid', () => {
    it('январь 2026, понедельник первый: корректная сетка', () => {
      const grid = buildMonthGrid(2026, 0, 1, '2026-01-15');
      expect(grid.cells.length).toBe(42);
      expect(grid.weeks.length).toBe(6);
      expect(grid.daysInMonth).toBe(31);
      expect(grid.cells[0].localDate).toBe('2025-12-29');
      expect(grid.cells[3].localDate).toBe('2026-01-01');
      expect(grid.cells[0].isCurrentMonth).toBe(false);
      expect(grid.cells[3].isCurrentMonth).toBe(true);
    });

    it('январь 2026, воскресенье первое: другое смещение', () => {
      const grid = buildMonthGrid(2026, 0, 0, '2026-01-15');
      expect(grid.cells[0].localDate).toBe('2025-12-28');
      expect(grid.cells[4].localDate).toBe('2026-01-01');
    });

    it('февраль 2026, воскресенье первое: нет смещения', () => {
      const grid = buildMonthGrid(2026, 1, 0, '2026-02-15');
      expect(grid.cells[0].localDate).toBe('2026-02-01');
      expect(grid.cells[0].isCurrentMonth).toBe(true);
      expect(grid.daysInMonth).toBe(28);
    });

    it('isToday корректно', () => {
      const grid = buildMonthGrid(2026, 0, 1, '2026-01-15');
      const todayCell = grid.cells.find((c) => c.localDate === '2026-01-15');
      expect(todayCell?.isToday).toBe(true);
      const otherCell = grid.cells.find((c) => c.localDate === '2026-01-16');
      expect(otherCell?.isToday).toBe(false);
    });

    it('weekStartsOn валидация', () => {
      expect(() => buildMonthGrid(2026, 0, 2 as WeekStart, '2026-01-15')).toThrow();
    });

    it('детерминированность', () => {
      const g1 = buildMonthGrid(2026, 0, 1, '2026-01-15');
      const g2 = buildMonthGrid(2026, 0, 1, '2026-01-15');
      expect(g1).toEqual(g2);
    });
  });

  describe('getDaySummary', () => {
    const entries: ActivityEntry[] = [
      { localDate: '2026-01-15', type: 'task' },
      { localDate: '2026-01-15', type: 'habit' },
      { localDate: '2026-01-15', type: 'journal' },
      { localDate: '2026-01-16', type: 'task' },
    ];

    it('агрегация типов', () => {
      const summary = getDaySummary(entries, '2026-01-15');
      expect(summary.tasks).toBe(1);
      expect(summary.habits).toBe(1);
      expect(summary.quests).toBe(0);
      expect(summary.journalEntries).toBe(1);
      expect(summary.media).toBe(0);
      expect(summary.total).toBe(3);
      expect(summary.hasActivity).toBe(true);
    });

    it('пустой день', () => {
      const empty = getDaySummary(entries, '2026-01-20');
      expect(empty.total).toBe(0);
      expect(empty.hasActivity).toBe(false);
    });

    it('валидация даты', () => {
      expect(() => getDaySummary(entries, 'invalid')).toThrow();
    });
  });

  describe('buildDaySummaries', () => {
    it('только дни в месяце', () => {
      const entries: ActivityEntry[] = [
        { localDate: '2026-01-15', type: 'task' },
        { localDate: '2026-02-01', type: 'task' },
      ];
      const summaries = buildDaySummaries(entries, 2026, 0);
      expect(summaries.size).toBe(1);
      expect(summaries.get('2026-01-15')?.total).toBe(1);
    });
  });

  describe('buildMonthSummary', () => {
    const entries: ActivityEntry[] = [
      { localDate: '2026-01-15', type: 'task' },
      { localDate: '2026-01-15', type: 'habit' },
      { localDate: '2026-01-16', type: 'task' },
      { localDate: '2026-01-16', type: 'quest' },
      { localDate: '2026-01-16', type: 'media' },
      { localDate: '2026-02-01', type: 'task' },
    ];

    it('итоги и активные дни', () => {
      const summary = buildMonthSummary(entries, 2026, 0);
      expect(summary.totalTasks).toBe(2);
      expect(summary.totalHabits).toBe(1);
      expect(summary.totalQuests).toBe(1);
      expect(summary.totalMedia).toBe(1);
      expect(summary.totalActivities).toBe(5);
      expect(summary.activeDays).toBe(2);
    });
  });

  describe('getActiveDates', () => {
    it('уникальные даты', () => {
      const entries: ActivityEntry[] = [
        { localDate: '2026-01-15', type: 'task' },
        { localDate: '2026-01-15', type: 'habit' },
        { localDate: '2026-01-16', type: 'task' },
      ];
      const dates = getActiveDates(entries);
      expect(dates.size).toBe(2);
      expect(dates.has('2026-01-15')).toBe(true);
      expect(dates.has('2026-01-16')).toBe(true);
    });
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/calendar создан: 3 файла.');
import { describe, expect, it } from 'vitest';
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

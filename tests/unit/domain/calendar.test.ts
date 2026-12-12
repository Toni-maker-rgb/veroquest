/**
 * Unit tests — Calendar domain (ТЗ §16, §27).
 * Covers: month grids, weekStartsOn 0/1, leap years, event grouping,
 * day summaries, range filtering, determinism.
 */
import { describe, expect, it } from 'vitest';
import {
  buildDaySummaries,
  buildMonthGrid,
  filterEventsByRange,
  firstOfMonth,
  gridDates,
  groupEventsByDate,
  isOwnMonthDate,
  isValidYearMonth,
  lastOfMonth,
  shiftMonth,
  weekdayLabels,
} from '../../../src/domain/calendar/calendar.js';
import type { CalendarEvent } from '../../../src/domain/calendar/types.js';

const ev = (localDate: string, kind: CalendarEvent['kind'], entityId: string, title = 'x'): CalendarEvent => ({
  localDate,
  kind,
  entityId,
  title,
});

describe('calendar: month bounds', () => {
  it('first/last day of a regular month', () => {
    expect(firstOfMonth(2026, 12)).toBe('2026-12-01');
    expect(lastOfMonth(2026, 12)).toBe('2026-12-31');
    expect(lastOfMonth(2026, 4)).toBe('2026-04-30');
  });

  it('leap and non-leap February', () => {
    expect(lastOfMonth(2024, 2)).toBe('2024-02-29'); // leap
    expect(lastOfMonth(2026, 2)).toBe('2026-02-28'); // common
    expect(lastOfMonth(1900 >= 1970 ? 2000 : 2000, 2)).toBe('2000-02-29'); // century leap
  });

  it('rejects invalid year/month instead of producing garbage', () => {
    expect(() => firstOfMonth(2026, 13)).toThrow(RangeError);
    expect(() => lastOfMonth(2026, 0)).toThrow(RangeError);
    expect(isValidYearMonth(2026.5, 1)).toBe(false);
  });

  it('shiftMonth normalizes across year boundaries', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 });
  });
});

describe('calendar: month grid & weekStartsOn (ТЗ §16)', () => {
  it('every row has exactly 7 days and rows cover the whole month', () => {
    for (let m = 1; m <= 12; m++) {
      for (const ws of [0, 1] as const) {
        const g = buildMonthGrid(2026, m, ws);
        for (const row of g.weeks) expect(row.length).toBe(7);
        expect(g.firstDay <= firstOfMonth(2026, m)).toBe(true);
        expect(g.lastDay >= lastOfMonth(2026, m)).toBe(true);
      }
    }
  });

  it('weekStartsOn=1 (Mon): first column is Monday', () => {
    const g = buildMonthGrid(2026, 12, 1);
    // weekdayOf: 0=Sun..6=Sat → Monday = 1
    for (const row of g.weeks) {
      expect(new Date(row[0] + 'T00:00:00Z').getUTCDay()).toBe(1);
    }
  });

  it('weekStartsOn=0 (Sun): first column is Sunday', () => {
    const g = buildMonthGrid(2026, 12, 0);
    for (const row of g.weeks) {
      expect(new Date(row[0] + 'T00:00:00Z').getUTCDay()).toBe(0);
    }
  });

  it('December 2026 (starts Tuesday): Mon-grid begins 2026-11-30, Sun-grid begins 2026-11-29', () => {
    expect(buildMonthGrid(2026, 12, 1).weeks[0][0]).toBe('2026-11-30');
    expect(buildMonthGrid(2026, 12, 0).weeks[0][0]).toBe('2026-11-29');
  });

  it('grid dates are contiguous and unique', () => {
    const dates = gridDates(buildMonthGrid(2026, 2, 1));
    expect(new Set(dates).size).toBe(dates.length);
    for (let i = 1; i < dates.length; i++) {
      expect(+new Date(dates[i]) - +new Date(dates[i - 1])).toBe(86_400_000);
    }
  });

  it('isOwnMonthDate distinguishes leading/trailing days', () => {
    const g = buildMonthGrid(2026, 12, 1);
    expect(isOwnMonthDate(g, '2026-11-30')).toBe(false);
    expect(isOwnMonthDate(g, '2026-12-01')).toBe(true);
    expect(isOwnMonthDate(g, '2026-12-31')).toBe(true);
    expect(isOwnMonthDate(g, '2027-01-03')).toBe(false);
  });

  it('rejects invalid weekStartsOn', () => {
    expect(() => buildMonthGrid(2026, 12, 2 as 1)).toThrow(RangeError);
  });

  it('weekdayLabels rotate with weekStartsOn', () => {
    expect(weekdayLabels(0)[0]).toBe('sun');
    expect(weekdayLabels(1)).toEqual(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  });
});

describe('calendar: events aggregation', () => {
  const events: CalendarEvent[] = [
    ev('2026-12-05', 'habit-completed', 'h1'),
    ev('2026-12-05', 'task-completed', 't1'),
    ev('2026-12-03', 'journal-entry', 'j1'),
    ev('2026-11-30', 'quest-completed', 'q1'),
    ev('bad-date', 'media', 'm1'),
  ];

  it('filterEventsByRange is inclusive on both ends', () => {
    const r = filterEventsByRange(events, '2026-12-03', '2026-12-05');
    expect(r.length).toBe(3);
  });

  it('groupEventsByDate skips malformed dates and groups by day', () => {
    const g = groupEventsByDate(events);
    expect(g.has('bad-date')).toBe(false);
    expect(g.get('2026-12-05')?.length).toBe(2);
    expect(g.get('2026-11-30')?.length).toBe(1);
  });

  it('grouping is deterministic: same input → same order (ТЗ §12)', () => {
    const a = [...groupEventsByDate(events).entries()].map(([k, v]) => k + ':' + v.map((e) => e.entityId).join(','));
    const b = [...groupEventsByDate([...events].reverse()).entries()].map(([k, v]) => k + ':' + v.map((e) => e.entityId).join(','));
    expect(a.sort()).toEqual(b.sort());
    // within one date the order must be identical regardless of input order
    expect(groupEventsByDate(events).get('2026-12-05')!.map((e) => e.entityId))
      .toEqual(groupEventsByDate([events[1], events[0]]).get('2026-12-05')!.map((e) => e.entityId));
  });

  it('buildDaySummaries produces one entry per day incl. empty days', () => {
    const xp = new Map([['2026-12-05', 40]]);
    const s = buildDaySummaries(events, xp, '2026-12-03', '2026-12-06');
    expect(s.map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(s[0]).toMatchObject({ eventsCount: 1, hasJournal: true, xpGained: 0 });
    expect(s[1]).toMatchObject({ eventsCount: 0, hasJournal: false, hasMedia: false });
    expect(s[2]).toMatchObject({ eventsCount: 2, xpGained: 40 });
    expect(s[3]).toMatchObject({ eventsCount: 0, xpGained: 0 }); // missing data ≠ invented activity
  });

  it('empty period renders correctly, no crash (ТЗ §18)', () => {
    const s = buildDaySummaries([], new Map(), '2026-12-01', '2026-12-02');
    expect(s.every((d) => d.eventsCount === 0 && d.xpGained === 0)).toBe(true);
  });
});

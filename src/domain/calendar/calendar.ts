/**
 * Veroquest 1.0 — Calendar domain logic (ТЗ §16).
 *
 * Pure functions only: the UI layer must obtain calendar data through
 * application queries, never directly from IndexedDB. This module provides
 * the deterministic date/grid math those queries rely on.
 *
 * Rules implemented here:
 * - Dates are local calendar dates (YYYY-MM-DD), timezone is resolved by the
 *   caller via `localDateInZone` before reaching this module (ТЗ §8).
 * - Week start is configurable: Sunday (0) or Monday (1) (ТЗ §16).
 * - Day aggregation merges events from all sources and derives per-day stats.
 */

import { addDays, dayDiff, isLocalDate, weekdayOf } from '../../shared/utils/date.js';
import type {
  CalendarEvent,
  DaySummary,
  MonthGrid,
  WeekStartsOn,
} from './types.js';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isValidYearMonth(year: number, month: number): boolean {
  return (
    Number.isInteger(year) &&
    year >= 1970 &&
    year <= 9999 &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12
  );
}

/** First day of a month as a local date string. */
export function firstOfMonth(year: number, month: number): string {
  if (!isValidYearMonth(year, month)) {
    throw new RangeError(`calendar: invalid year/month ${year}-${month}`);
  }
  return `${year}-${pad2(month)}-01`;
}

/** Last day of a month as a local date string. */
export function lastOfMonth(year: number, month: number): string {
  if (!isValidYearMonth(year, month)) {
    throw new RangeError(`calendar: invalid year/month ${year}-${month}`);
  }
  // Day 0 of next month == last day of this month.
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad2(month)}-${pad2(last)}`;
}

/** Shift a (year, month) pair; month may be any integer (normalized). */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12 + 12) % 12 + 1 };
}

/**
 * Build the visible grid for a month. The grid always starts on the configured
 * week-start weekday and ends on the day before the next week-start, so every
 * row has exactly 7 days. Days of adjacent months are included (standard
 * month-view behaviour) — callers decide how to dim them.
 */
export function buildMonthGrid(year: number, month: number, weekStartsOn: WeekStartsOn): MonthGrid {
  if (weekStartsOn !== 0 && weekStartsOn !== 1) {
    throw new RangeError('calendar: weekStartsOn must be 0 (Sun) or 1 (Mon)');
  }
  const first = firstOfMonth(year, month);
  const last = lastOfMonth(year, month);

  const firstWeekday = weekdayOf(first); // 0=Sun..6=Sat
  const lead = (firstWeekday - weekStartsOn + 7) % 7;
  const gridStart = addDays(first, -lead);

  const totalDays = dayDiff(gridStart, last) + 1;
  const rows = Math.ceil(totalDays / 7);

  const weeks: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    for (let c = 0; c < 7; c++) {
      row.push(addDays(gridStart, r * 7 + c));
    }
    weeks.push(row);
  }

  return {
    year,
    month,
    weekStartsOn,
    weeks,
    firstDay: gridStart,
    lastDay: weeks[rows - 1][6],
  };
}

/** All localDates covered by a grid (inclusive), flat. */
export function gridDates(grid: MonthGrid): string[] {
  return grid.weeks.flat();
}

/** True when `date` belongs to the grid's own month (not a leading/trailing day). */
export function isOwnMonthDate(grid: MonthGrid, date: string): boolean {
  return inRange(date, firstOfMonth(grid.year, grid.month), lastOfMonth(grid.year, grid.month));
}

function inRange(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

/** Clamp a set of events to an inclusive [from, to] local-date range. */
export function filterEventsByRange(events: CalendarEvent[], from: string, to: string): CalendarEvent[] {
  if (!isLocalDate(from) || !isLocalDate(to)) {
    throw new RangeError('calendar: range bounds must be YYYY-MM-DD');
  }
  return events.filter((e) => isLocalDate(e.localDate) && e.localDate >= from && e.localDate <= to);
}

/** Group events by their local date, sorted lexicographically (= chronologically). */
export function groupEventsByDate(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    if (!isLocalDate(e.localDate)) continue; // skip malformed, never crash the view
    const arr = map.get(e.localDate);
    if (arr) arr.push(e);
    else map.set(e.localDate, [e]);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.entityId < b.entityId ? -1 : 1));
  }
  return map;
}

/**
 * Per-day summaries for every date in [from, to]. XP contribution is supplied
 * by the caller (already computed by the Progress Engine — formulas must not
 * be duplicated here, ТЗ §12/§18).
 */
export function buildDaySummaries(
  events: CalendarEvent[],
  xpByDate: Map<string, number>,
  from: string,
  to: string,
): DaySummary[] {
  const grouped = groupEventsByDate(filterEventsByRange(events, from, to));
  const out: DaySummary[] = [];
  let cursor = from;
  while (cursor <= to) {
    const dayEvents = grouped.get(cursor) ?? [];
    out.push({
      localDate: cursor,
      eventsCount: dayEvents.length,
      xpGained: xpByDate.get(cursor) ?? 0,
      hasJournal: dayEvents.some((e) => e.kind === 'journal-entry'),
      hasMedia: dayEvents.some((e) => e.kind === 'media' || e.kind === 'journal-entry'),
    });
    cursor = addDays(cursor, 1);
  }
  return out;
}

/** Weekday header labels honoring weekStartsOn. Locale-independent keys. */
export function weekdayLabels(weekStartsOn: WeekStartsOn): string[] {
  const base = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const shift = weekStartsOn === 1 ? 1 : 0;
  return base.slice(shift).concat(base.slice(0, shift));
}

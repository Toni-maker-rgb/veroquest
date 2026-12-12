/**
 * Veroquest 1.0 — Calendar domain types (ТЗ §16).
 * Pure data contracts: no browser APIs, no IndexedDB, no DOM (ТЗ §4.3).
 */

export type CalendarEventKind =
  | 'habit-completed'
  | 'habit-skipped'
  | 'habit-missed'
  | 'task-completed'
  | 'quest-completed'
  | 'journal-entry'
  | 'media'
  | 'pomodoro';

/** A single day-cell summary (дневная статистика, ТЗ §16). */
export interface DaySummary {
  localDate: string; // YYYY-MM-DD, локальная календарная дата
  eventsCount: number;
  xpGained: number;
  hasJournal: boolean;
  hasMedia: boolean;
}

/** One item rendered on a calendar day / in the day detail sheet. */
export interface CalendarEvent {
  localDate: string;
  kind: CalendarEventKind;
  entityId: string;
  title: string;
  /** Optional secondary line (time, category, counter…). */
  meta?: string;
}

export type WeekStartsOn = 0 | 1; // 0 = Sunday, 1 = Monday (ТЗ §6 ProfileSettings)

/** Inclusive month grid: rows of 7 localDates; leading/trailing days of adjacent months included. */
export interface MonthGrid {
  year: number;
  month: number; // 1..12
  weekStartsOn: WeekStartsOn;
  weeks: string[][]; // [week][weekday] -> YYYY-MM-DD
  firstDay: string;
  lastDay: string;
}

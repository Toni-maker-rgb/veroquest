import type { VeroquestDB } from '../../infrastructure/database/db';
import type { MonthGrid, DaySummary, MonthSummary } from '../../domain/calendar/types';

export interface CalendarServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
}

export interface MonthView {
  grid: MonthGrid;
  days: Map<string, DaySummary>;
  summary: MonthSummary;
}

export interface DayView {
  summary: DaySummary;
  tasks: Array<{ id: string; title: string; done: boolean }>;
  habits: Array<{ id: string; title: string; done: boolean }>;
  journal: Array<{ id: string; text: string }>;
}
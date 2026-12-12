export type WeekStart = 0 | 1;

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
}
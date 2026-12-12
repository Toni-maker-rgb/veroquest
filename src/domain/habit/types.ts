export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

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

import type { VeroquestDB } from '../../infrastructure/database/db';
import type { Habit, HabitLog } from '../../domain/habit/types';

export interface HabitServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface HabitActionResult {
  habit: Habit;
  changed: boolean;
  completionsToday: number;
  totalXp: number;
  level: number;
  streak: { current: number; best: number };
}
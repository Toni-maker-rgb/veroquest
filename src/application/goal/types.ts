import type { VeroquestDB } from '../../infrastructure/database/db';
import type { Goal } from '../../domain/goal/types';

export interface GoalServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface GoalActionResult {
  goal: Goal;
  changed: boolean;
  totalXp: number;
  level: number;
  overdue: boolean;
}
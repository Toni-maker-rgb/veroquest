import type { VeroquestDB } from '../../infrastructure/database/db';
import type { Task } from '../../domain/task/types';

export interface TaskServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface TaskActionResult {
  task: Task;
  changed: boolean;
  totalXp: number;
  level: number;
}
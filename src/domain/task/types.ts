export type TaskStatus = 'active' | 'completed' | 'cancelled' | 'archived';
export type TaskPriority = 1 | 2 | 3;
export type TaskDifficulty = 1 | 2 | 3 | 4 | 5;
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type RecurrenceRule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: Weekday[] }
  | { kind: 'everyNDays'; n: number };

export interface Task {
  id: string;
  profileId: string;
  title: string;
  description?: string;
  categoryId?: string;
  status: TaskStatus;
  priority: TaskPriority;
  difficulty: TaskDifficulty;
  dueAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  archivedAt?: string;
  recurrence?: RecurrenceRule;
}

export interface TaskDraft {
  title: string;
  description?: string;
  categoryId?: string;
  priority?: TaskPriority;
  difficulty?: TaskDifficulty;
  dueAt?: string;
  recurrence?: RecurrenceRule;
}

export type TaskEventType = 'task_completed' | 'task_completion_reversed';

export interface TaskEvent {
  id: string;
  profileId: string;
  taskId: string;
  type: TaskEventType;
  occurredAt: string;
  idempotencyKey: string;
  reversalOf?: string;
}

export interface TaskPatch {
  title?: string;
  description?: string;
  categoryId?: string;
  priority?: TaskPriority;
  difficulty?: TaskDifficulty;
  dueAt?: string;
  recurrence?: RecurrenceRule;
}

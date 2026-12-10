export type GoalStatus = 'active' | 'done';
export type GoalCategory = 'training' | 'finance' | 'reading' | 'health' | 'study' | 'life';

export interface Goal {
  id: string;
  title: string;
  cat: GoalCategory;
  target: number;
  unit: string;
  progress: number;
  created: number;
  deadline: number;
  status: GoalStatus;
  linked: boolean;
  doneAt: number;
  updatedAt: number;
}

export interface GoalDraft {
  title: string;
  cat: GoalCategory;
  target: number;
  unit: string;
  deadline: number;
  linked: boolean;
}

export type GoalFilter = 'all' | 'active' | 'done' | 'overdue';
export type GoalSort = 'manual' | 'deadline' | 'progress' | 'new';

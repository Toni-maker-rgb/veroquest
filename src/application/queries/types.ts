import type { TaskStatus } from '../../domain/task/types';
import type { ActivityStreak, LevelProgress } from '../../domain/progress/types';

export interface DashboardTaskView {
  id: string;
  title: string;
  status: TaskStatus;
  priority: number;
  difficulty: number;
  overdue: boolean;
  scheduledToday: boolean;
  doneToday: boolean;
}

export interface DashboardHabitView {
  id: string;
  title: string;
  scheduledToday: boolean;
  completionsToday: number;
  targetPerDay: number;
  doneToday: boolean;
  streakCurrent: number;
}

export interface DashboardTotals {
  tasksActive: number;
  tasksDoneToday: number;
  habitsScheduled: number;
  habitsDoneToday: number;
}

export interface DashboardView {
  profileId: string;
  profileName: string;
  localDate: string;
  totalXp: number;
  level: LevelProgress;
  streak: ActivityStreak;
  indexValue: number;
  tasks: DashboardTaskView[];
  habits: DashboardHabitView[];
  totals: DashboardTotals;
}
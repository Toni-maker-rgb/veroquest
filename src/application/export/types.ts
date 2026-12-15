import type { Profile } from '../../domain/profile/types';
import type { Task, TaskEvent } from '../../domain/task/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Category } from '../../domain/category/types';
import type { Quest } from '../../domain/quest/types';
import type { Goal } from '../../domain/goal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { UserAchievement } from '../../domain/achievement/types';
import type { JournalEntry } from '../../domain/journal/types';
import type { PomodoroSessionRecord, SettingsRecord } from '../../infrastructure/database/db';

export interface ExportMedia {
  id: string;
  profileId: string;
  mimeType: string;
  size: number;
  createdAt: string;
  fileName?: string;
  dataBase64: string;
}

export interface ExportPayload {
  version: string;
  exportedAt: string;
  profileId: string;
  profile: Profile;
  tasks: Task[];
  taskEvents: TaskEvent[];
  habits: Habit[];
  habitLogs: HabitLog[];
  categories: Category[];
  quests: Quest[];
  goals: Goal[];
  progressEvents: ProgressEvent[];
  userAchievements: UserAchievement[];
  journalEntries: JournalEntry[];
  media: ExportMedia[];
  pomodoroSessions: PomodoroSessionRecord[];
  settings: SettingsRecord[];
}

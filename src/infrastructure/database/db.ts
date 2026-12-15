import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { Profile } from '../../domain/profile/types';
import type { Task, TaskEvent } from '../../domain/task/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Category } from '../../domain/category/types';
import type { Quest } from '../../domain/quest/types';
import type { Goal } from '../../domain/goal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { Achievement, UserAchievement } from '../../domain/achievement/types';
import type { JournalEntry } from '../../domain/journal/types';

export interface MediaRecord {
  id: string;
  profileId: string;
  mimeType: string;
  size: number;
  createdAt: string;
  data: Uint8Array;
  fileName?: string;
}

export interface PomodoroSessionRecord {
  id: string;
  profileId: string;
  taskId?: string;
  mode: 'focus' | 'short-break' | 'long-break';
  plannedSeconds: number;
  actualSeconds: number;
  startedAt: string;
  endedAt?: string;
  status: 'completed' | 'interrupted';
}

export interface SettingsRecord {
  id: string;
  profileId: string;
  key: string;
  value: string;
  updatedAt: string;
}

export interface LicenseRecord {
  id: string;
  sku: string;
  licenseId: string;
  issuedAt: string;
  activatedAt?: string;
  customerReference?: string;
  productVersion?: string;
  payload: string;
  signature: string;
}

export interface SyncQueueRecord {
  id: string;
  profileId: string;
  entityType: string;
  entityId: string;
  operation: 'create' | 'update' | 'delete';
  payload: string;
  createdAt: string;
  status: 'pending' | 'synced' | 'failed';
}

export interface MetadataRecord {
  key: string;
  value: string;
  updatedAt: string;
}

export class VeroquestDB extends Dexie {
  profiles!: Table<Profile, string>;
  tasks!: Table<Task, string>;
  taskEvents!: Table<TaskEvent, string>;
  habits!: Table<Habit, string>;
  habitLogs!: Table<HabitLog, string>;
  categories!: Table<Category, string>;
  quests!: Table<Quest, string>;
  goals!: Table<Goal, string>;
  progressEvents!: Table<ProgressEvent, string>;
  achievements!: Table<Achievement, string>;
  userAchievements!: Table<UserAchievement, string>;
  journalEntries!: Table<JournalEntry, string>;
  media!: Table<MediaRecord, string>;
  pomodoroSessions!: Table<PomodoroSessionRecord, string>;
  settings!: Table<SettingsRecord, string>;
  licenses!: Table<LicenseRecord, string>;
  syncQueue!: Table<SyncQueueRecord, string>;
  metadata!: Table<MetadataRecord, string>;

  constructor(dbName?: string) {
    super(dbName || 'veroquest');

    this.version(1).stores({
      profiles: 'id, name, isDemo, archivedAt, updatedAt',
      tasks: 'id, profileId, categoryId, status, dueAt, updatedAt, [profileId+updatedAt]',
      habits: 'id, profileId, categoryId, archivedAt, createdAt',
      habitLogs: 'id, profileId, habitId, localDate, [profileId+localDate], [habitId+localDate]',
      categories: 'id, profileId, isSystem, archivedAt',
      quests: 'id, profileId, status, createdAt, updatedAt, [profileId+updatedAt]',
      goals: 'id, profileId, status, deadline, updatedAt, [profileId+updatedAt]',
      progressEvents: 'id, profileId, entityType, entityId, &idempotencyKey, occurredAt, [profileId+occurredAt]',
      achievements: 'id, &code',
      userAchievements: 'id, profileId, achievementCode, [profileId+achievementCode]',
      journalEntries: 'id, profileId, localDate, updatedAt, [profileId+localDate]',
      media: 'id, profileId, mimeType, createdAt',
      pomodoroSessions: 'id, profileId, taskId, mode, startedAt, status',
      settings: 'id, profileId, key, [profileId+key]',
      licenses: 'id, sku, licenseId, activatedAt',
      syncQueue: 'id, profileId, status, createdAt',
      metadata: 'key, updatedAt',
    });

    this.version(2).stores({
      taskEvents: 'id, profileId, taskId, idempotencyKey, occurredAt, [taskId+idempotencyKey]'
    });
  }
}

export function createDB(dbName?: string): VeroquestDB {
  return new VeroquestDB(dbName);
}

export const db = createDB();

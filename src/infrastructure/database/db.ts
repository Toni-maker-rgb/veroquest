// VQ-004 · IndexedDB (Dexie) — infrastructure layer (ТЗ §19)
// Название базы: veroquest. Таблицы и индексы соответствуют ТЗ §19.
// UI и application layer не обращаются к этому модулю напрямую за пределами repositories/services.
import { Dexie, type Table } from 'dexie';
import type { Profile } from '../../domain/profile/types';
import type { Task, TaskEvent } from '../../domain/task/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Category } from '../../domain/category/types';
import type { Quest } from '../../domain/quest/types';
import type { Goal } from '../../domain/goal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { Achievement, UserAchievement } from '../../domain/achievement/types';
import type { JournalEntry, MediaMeta } from '../../domain/journal/types';
import type {
  PomodoroSessionRecord, LicenseRecord, SyncQueueItem, MetadataRecord, SettingsRecord
} from '../../shared/schemas/entities';

/** Схема БД версии 5 (совпадает с APP_CONFIG.schema). */
export const SCHEMA_VERSION = 5;
export const DB_NAME = 'veroquest';

export interface MediaBlobRow {
  id: string;               // = mediaMeta.id
  profileId: string;
  blob: Blob;
  createdAt: string;
}

export interface StreakFreezeRow {
  id: string;
  profileId: string;
  localDate: string;        // день, закрытый заморозкой
  grantedAt: string;
  usedAt?: string;
}

export class VeroquestDatabase extends Dexie {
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
  media!: Table<MediaMeta, string>;
  mediaBlobs!: Table<MediaBlobRow, string>;
  pomodoroSessions!: Table<PomodoroSessionRecord, string>;
  streakFreezes!: Table<StreakFreezeRow, string>;
  settings!: Table<SettingsRecord, string>;
  licenses!: Table<LicenseRecord, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  metadata!: Table<MetadataRecord, string>;

  constructor(name: string = DB_NAME) {
    super(name);

    // v1..v4 — исторические шаги схемы legacy-периода (зафиксированы для совместимости
    // с уже установленными локальными сборками dev; пересоздания таблиц не было до v5).
    this.version(1).stores({ profiles: 'id' });
    this.version(2).stores({ tasks: 'id, profileId' });
    this.version(3).stores({ progressEvents: 'id, profileId, [profileId+occurredAt]' });
    this.version(4).stores({ metadata: 'key' });

    // v5 — целевая схема ТЗ §19. Индексы: id; profileId; [profileId+updatedAt];
    // [profileId+localDate]; entityId; idempotencyKey (+ специфичные для таблиц).
    this.version(SCHEMA_VERSION).stores({
      profiles: 'id, updatedAt, archivedAt',
      tasks: 'id, profileId, status, dueAt, [profileId+updatedAt], [profileId+status], [profileId+dueAt]',
      taskEvents: 'id, profileId, taskId, idempotencyKey, [profileId+taskId], [taskId+idempotencyKey]',
      habits: 'id, profileId, [profileId+updatedAt], archivedAt',
      habitLogs: 'id, profileId, habitId, [profileId+localDate], [habitId+localDate]',
      categories: 'id, profileId, [profileId+updatedAt], title',
      quests: 'id, profileId, status, [profileId+updatedAt], [profileId+status]',
      goals: 'id, deadline, status, updatedAt',
      progressEvents: 'id, profileId, entityId, idempotencyKey, occurredAt, [profileId+occurredAt], [profileId+entityType], [profileId+idempotencyKey]',
      achievements: 'id, code',
      userAchievements: 'id, profileId, achievementCode, [profileId+achievementCode]',
      journalEntries: 'id, profileId, localDate, [profileId+localDate], [profileId+updatedAt]',
      media: 'id, profileId, createdAt, [profileId+createdAt]',
      mediaBlobs: 'id, profileId',
      pomodoroSessions: 'id, profileId, taskId, startedAt, [profileId+startedAt]',
      streakFreezes: 'id, profileId, localDate, [profileId+localDate]',
      settings: 'profileId',
      licenses: 'licenseId, sku',
      syncQueue: '++seq, profileId, queuedAt',
      metadata: 'key'
    });
  }
}

let sharedDb: VeroquestDatabase | null = null;

/** Единственный экземпляр основной базы приложения. */
export function getDb(): VeroquestDatabase {
  if (!sharedDb) sharedDb = new VeroquestDatabase();
  return sharedDb;
}

/** Закрыть соединение (тесты / перезапуск). */
export async function closeDb(): Promise<void> {
  if (sharedDb) {
    sharedDb.close();
    sharedDb = null;
  }
}

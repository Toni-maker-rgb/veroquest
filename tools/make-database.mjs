import fs from 'node:fs';
import path from 'node:path';

const files = {

  'src/infrastructure/database/db.ts': `import Dexie from 'dexie';
import type { Table } from 'dexie';
import type { Profile } from '../../domain/profile/types';
import type { Task } from '../../domain/task/types';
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
  }
}

export function createDB(dbName?: string): VeroquestDB {
  return new VeroquestDB(dbName);
}

export const db = createDB();
`,

  'tests/unit/infrastructure/db-schema.test.ts': `import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import type { Profile } from '../../../src/domain/profile/types';

function uniqueName(): string {
  return 'test-db-' + Math.random().toString(36).slice(2, 10);
}

describe('infrastructure/database schema', () => {
  it('создаёт все 17 таблиц', () => {
    const testDb = createDB(uniqueName());
    const tableNames = [
      'profiles', 'tasks', 'habits', 'habitLogs', 'categories',
      'quests', 'goals', 'progressEvents', 'achievements',
      'userAchievements', 'journalEntries', 'media',
      'pomodoroSessions', 'settings', 'licenses', 'syncQueue', 'metadata',
    ];
    for (const name of tableNames) {
      expect((testDb as Record<string, unknown>)[name], 'Таблица ' + name + ' не найдена').toBeDefined();
    }
  });

  it('добавляет и читает профиль', async () => {
    const testDb = createDB(uniqueName());
    const profile: Profile = {
      id: 'p1',
      name: 'Тест',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      isDemo: false,
      settings: { language: 'ru', theme: 'dark', weekStartsOn: 1, timezone: 'UTC' },
    };
    await testDb.profiles.add(profile);
    const read = await testDb.profiles.get('p1');
    expect(read?.name).toBe('Тест');
    expect(read?.isDemo).toBe(false);
    await testDb.delete();
  });

  it('отклоняет дубликат по первичному ключу', async () => {
    const testDb = createDB(uniqueName());
    const profile: Profile = {
      id: 'p1',
      name: 'Тест',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      isDemo: false,
      settings: { language: 'ru', theme: 'dark', weekStartsOn: 1, timezone: 'UTC' },
    };
    await testDb.profiles.add(profile);
    await expect(testDb.profiles.add(profile)).rejects.toThrow();
    await testDb.delete();
  });

  it('уникальный индекс idempotencyKey в progressEvents', async () => {
    const testDb = createDB(uniqueName());
    const ev1 = {
      id: 'e1', profileId: 'p1', entityType: 'task' as const, entityId: 't1',
      eventType: 'award', points: 10, occurredAt: '2026-01-01T00:00:00Z',
      idempotencyKey: 'key-1',
    };
    const ev2 = { ...ev1, id: 'e2' };
    await testDb.progressEvents.add(ev1);
    await expect(testDb.progressEvents.add(ev2)).rejects.toThrow();
    await testDb.delete();
  });

  it('составной индекс [profileId+localDate] в habitLogs', async () => {
    const testDb = createDB(uniqueName());
    await testDb.habitLogs.add({
      id: 'hl1', profileId: 'p1', habitId: 'h1', localDate: '2026-01-01',
      status: 'completed', completedAt: '2026-01-01T08:00:00Z',
    });
    await testDb.habitLogs.add({
      id: 'hl2', profileId: 'p1', habitId: 'h2', localDate: '2026-01-01',
      status: 'skipped',
    });
    const found = await testDb.habitLogs
      .where('[profileId+localDate]')
      .equals(['p1', '2026-01-01'])
      .toArray();
    expect(found.length).toBe(2);
    await testDb.delete();
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('VQ-004a: схема базы данных и тесты созданы.');
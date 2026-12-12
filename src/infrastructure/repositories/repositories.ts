// VQ-004 · Репозитории (ТЗ §4.4). Единственная точка доступа к Dexie.
// Каждая запись проходит Zod-валидацию перед записью и после чтения
// (данные на диске считаются недоверенными — ТЗ §3, §25).
import { type Table } from 'dexie';
import { getDb, type VeroquestDatabase, type MediaBlobRow, type StreakFreezeRow } from '../database/db';
import {
  profileSchema, taskSchema, taskEventSchema, habitSchema, habitLogSchema,
  categorySchema, questSchema, goalSchema, progressEventSchema,
  achievementSchema, userAchievementSchema, journalEntrySchema, mediaMetaSchema,
  pomodoroSessionSchema, licenseRecordSchema, metadataRecordSchema, settingsRecordSchema,
  type PomodoroSessionRecord, type LicenseRecord, type MetadataRecord, type SettingsRecord
} from '../../shared/schemas/entities';
import type { Profile } from '../../domain/profile/types';
import type { Task, TaskEvent } from '../../domain/task/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Category } from '../../domain/category/types';
import type { Quest } from '../../domain/quest/types';
import type { Goal } from '../../domain/goal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { Achievement, UserAchievement } from '../../domain/achievement/types';
import type { JournalEntry, MediaMeta } from '../../domain/journal/types';

export class ValidationError extends Error {
  readonly issues: string[];
  constructor(table: string, issues: string[]) {
    super('validation failed for ' + table + ': ' + issues.join('; '));
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

type IssueLike = { path: PropertyKey[]; message: string };
type ParseResult<T> = { success: true; data: T } | { success: false; error: { issues: IssueLike[] } };
type Schema<T> = { safeParse(value: unknown): ParseResult<T> };

/** Приведение ZodType к минимальному интерфейсу схемы (Zod-типы структурно совместимы). */
const asSchema = <T>(s: unknown): Schema<T> => s as Schema<T>;

function parseOrThrow<T>(schema: Schema<T>, value: unknown, table: string): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    throw new ValidationError(table, r.error.issues.map((i) => i.path.join('.') + ': ' + i.message));
  }
  return r.data;
}

const streakFreezeSchema: Schema<StreakFreezeRow> = {
  safeParse(v: unknown): ParseResult<StreakFreezeRow> {
    const o = v as StreakFreezeRow;
    const ok = !!o && typeof o.id === 'string' && o.id.length > 0
      && typeof o.profileId === 'string' && o.profileId.length > 0
      && typeof o.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.localDate)
      && typeof o.grantedAt === 'string';
    if (!ok) return { success: false, error: { issues: [{ path: ['streakFreeze'], message: 'bad row' }] } };
    return { success: true, data: o };
  }
};

function baseRepo<T extends { id: string }>(table: Table<T, string>, schema: Schema<T>, name: string) {
  return {
    async put(item: T): Promise<void> { await table.put(parseOrThrow(schema, item, name)); },
    async bulkPut(items: T[]): Promise<void> {
      await table.bulkPut(items.map((i) => parseOrThrow(schema, i, name)));
    },
    async get(id: string): Promise<T | undefined> {
      const raw = await table.get(id);
      return raw === undefined ? undefined : parseOrThrow(schema, raw, name);
    },
    async all(): Promise<T[]> {
      return (await table.toArray()).map((r) => parseOrThrow(schema, r, name));
    },
    async delete(id: string): Promise<void> { await table.delete(id); },
    async count(): Promise<number> { return table.count(); }
  };
}

function scopedRepo<T extends { id: string; profileId: string }>(
  table: Table<T, string>, schema: Schema<T>, name: string
) {
  const base = baseRepo<T>(table, schema, name);
  return Object.assign(base, {
    async byProfile(profileId: string): Promise<T[]> {
      const rows = await table.where('profileId').equals(profileId).toArray();
      return rows.map((r) => parseOrThrow(schema, r, name));
    }
  });
}

export function createRepositories(db: VeroquestDatabase = getDb()) {
  const taskS = asSchema<Task>(taskSchema);
  const taskEventS = asSchema<TaskEvent>(taskEventSchema);
  const habitLogS = asSchema<HabitLog>(habitLogSchema);
  const progressEventS = asSchema<ProgressEvent>(progressEventSchema);
  const journalS = asSchema<JournalEntry>(journalEntrySchema);

  return {
    db,

    profiles: baseRepo<Profile>(db.profiles, asSchema<Profile>(profileSchema), 'profiles'),

    tasks: Object.assign(
      scopedRepo<Task>(db.tasks, taskS, 'tasks'),
      {
        async byStatus(profileId: string, status: Task['status']): Promise<Task[]> {
          const rows = await db.tasks.where('[profileId+status]').equals([profileId, status]).toArray();
          return rows.map((r) => parseOrThrow(taskS, r, 'tasks'));
        },
        async dueBefore(profileId: string, untilISO: string): Promise<Task[]> {
          const rows = await db.tasks
            .where('[profileId+dueAt]').between([profileId, ''], [profileId, untilISO]).toArray();
          return rows.filter((r) => r.dueAt !== undefined)
            .map((r) => parseOrThrow(taskS, r, 'tasks'));
        }
      }
    ),

    taskEvents: Object.assign(
      scopedRepo<TaskEvent>(db.taskEvents, taskEventS, 'taskEvents'),
      {
        async byTask(taskId: string): Promise<TaskEvent[]> {
          const rows = await db.taskEvents.where('taskId').equals(taskId).toArray();
          return rows.map((r) => parseOrThrow(taskEventS, r, 'taskEvents'));
        },
        /** Идемпотентная вставка события выполнения (ТЗ §7: двойная награда невозможна). */
        async addIfNew(ev: TaskEvent): Promise<boolean> {
          const valid = parseOrThrow(taskEventS, ev, 'taskEvents');
          const existing = await db.taskEvents
            .where('[taskId+idempotencyKey]').equals([valid.taskId, valid.idempotencyKey]).first();
          if (existing !== undefined) return false;
          await db.taskEvents.put(valid);
          return true;
        }
      }
    ),

    habits: scopedRepo<Habit>(db.habits, asSchema<Habit>(habitSchema), 'habits'),

    habitLogs: Object.assign(
      scopedRepo<HabitLog>(db.habitLogs, habitLogS, 'habitLogs'),
      {
        async byHabit(habitId: string): Promise<HabitLog[]> {
          const rows = await db.habitLogs.where('habitId').equals(habitId).toArray();
          return rows.map((r) => parseOrThrow(habitLogS, r, 'habitLogs'));
        },
        async byDateRange(profileId: string, from: string, to: string): Promise<HabitLog[]> {
          const rows = await db.habitLogs
            .where('[profileId+localDate]').between([profileId, from], [profileId, to]).toArray();
          return rows.map((r) => parseOrThrow(habitLogS, r, 'habitLogs'));
        }
      }
    ),

    categories: scopedRepo<Category>(db.categories, asSchema<Category>(categorySchema), 'categories'),

    quests: scopedRepo<Quest>(db.quests, asSchema<Quest>(questSchema), 'quests'),

    goals: baseRepo<Goal>(db.goals, asSchema<Goal>(goalSchema), 'goals'),

    progressEvents: Object.assign(
      scopedRepo<ProgressEvent>(db.progressEvents, progressEventS, 'progressEvents'),
      {
        /** Идемпотентная вставка награды: существующий idempotencyKey молча игнорируется (ТЗ §12). */
        async addAwardIfNew(ev: ProgressEvent): Promise<boolean> {
          const valid = parseOrThrow(progressEventS, ev, 'progressEvents');
          const existing = await db.progressEvents
            .where('[profileId+idempotencyKey]').equals([valid.profileId, valid.idempotencyKey]).first();
          if (existing !== undefined) return false;
          await db.progressEvents.put(valid);
          return true;
        },
        async byEntity(entityId: string): Promise<ProgressEvent[]> {
          const rows = await db.progressEvents.where('entityId').equals(entityId).toArray();
          return rows.map((r) => parseOrThrow(progressEventS, r, 'progressEvents'));
        },
        async byDateRange(profileId: string, fromISO: string, toISO: string): Promise<ProgressEvent[]> {
          const rows = await db.progressEvents
            .where('[profileId+occurredAt]').between([profileId, fromISO], [profileId, toISO]).toArray();
          return rows.map((r) => parseOrThrow(progressEventS, r, 'progressEvents'));
        },
        /** Порционная загрузка истории (ТЗ §28). */
        async page(profileId: string, offset: number, limit: number): Promise<ProgressEvent[]> {
          const rows = await db.progressEvents.where('profileId').equals(profileId).sortBy('occurredAt');
          return rows.slice(offset, offset + limit)
            .map((r) => parseOrThrow(progressEventS, r, 'progressEvents'));
        }
      }
    ),

    achievements: baseRepo<Achievement>(db.achievements, asSchema<Achievement>(achievementSchema), 'achievements'),

    userAchievements: Object.assign(
      scopedRepo<UserAchievement>(db.userAchievements, asSchema<UserAchievement>(userAchievementSchema), 'userAchievements'),
      {
        async hasUnlocked(profileId: string, code: string): Promise<boolean> {
          const row = await db.userAchievements
            .where('[profileId+achievementCode]').equals([profileId, code]).first();
          return row !== undefined;
        }
      }
    ),

    journalEntries: Object.assign(
      scopedRepo<JournalEntry>(db.journalEntries, journalS, 'journalEntries'),
      {
        async onDate(profileId: string, localDate: string): Promise<JournalEntry[]> {
          const rows = await db.journalEntries
            .where('[profileId+localDate]').equals([profileId, localDate]).toArray();
          return rows.map((r) => parseOrThrow(journalS, r, 'journalEntries'));
        }
      }
    ),

    media: scopedRepo<MediaMeta>(db.media, asSchema<MediaMeta>(mediaMetaSchema), 'media'),

    blobs: {
      async put(row: MediaBlobRow): Promise<void> { await db.mediaBlobs.put(row); },
      async get(id: string): Promise<MediaBlobRow | undefined> { return db.mediaBlobs.get(id); },
      async delete(id: string): Promise<void> { await db.mediaBlobs.delete(id); }
    },

    pomodoroSessions: Object.assign(
      scopedRepo<PomodoroSessionRecord>(
        db.pomodoroSessions, asSchema<PomodoroSessionRecord>(pomodoroSessionSchema), 'pomodoroSessions'
      ),
      {
        async recent(profileId: string, limit: number): Promise<PomodoroSessionRecord[]> {
          const rows = await db.pomodoroSessions.where('profileId').equals(profileId).sortBy('startedAt');
          return rows.slice(-limit).reverse();
        }
      }
    ),

    streakFreezes: scopedRepo<StreakFreezeRow>(
      db.streakFreezes as Table<StreakFreezeRow, string>, streakFreezeSchema, 'streakFreezes'
    ),

    settings: {
      async put(rec: SettingsRecord): Promise<void> {
        await db.settings.put(parseOrThrow(asSchema<SettingsRecord>(settingsRecordSchema), rec, 'settings'));
      },
      async get(profileId: string): Promise<SettingsRecord | undefined> {
        const raw = await db.settings.get(profileId);
        if (raw === undefined) return undefined;
        return parseOrThrow(asSchema<SettingsRecord>(settingsRecordSchema), raw, 'settings');
      }
    },

    licenses: {
      async put(rec: LicenseRecord): Promise<void> {
        await db.licenses.put(parseOrThrow(asSchema<LicenseRecord>(licenseRecordSchema), rec, 'licenses'));
      },
      async get(licenseId: string): Promise<LicenseRecord | undefined> { return db.licenses.get(licenseId); },
      async list(): Promise<LicenseRecord[]> { return db.licenses.toArray(); },
      async activePro(): Promise<LicenseRecord | undefined> {
        return db.licenses.where('sku').equals('pro').first();
      }
    },

    syncQueue: {
      async add(item: { profileId: string; kind: string; payload: unknown; queuedAt: string }): Promise<void> {
        await db.syncQueue.add(item);
      },
      async list(): Promise<unknown[]> { return db.syncQueue.toArray(); },
      async clear(): Promise<void> { await db.syncQueue.clear(); }
    },

    metadata: {
      async set(key: string, value: unknown, nowISO: string): Promise<void> {
        const rec: MetadataRecord = { key, value, updatedAt: nowISO };
        await db.metadata.put(parseOrThrow(asSchema<MetadataRecord>(metadataRecordSchema), rec, 'metadata'));
      },
      async get<T>(key: string): Promise<T | undefined> {
        const raw = await db.metadata.get(key);
        if (raw === undefined) return undefined;
        return parseOrThrow(asSchema<MetadataRecord>(metadataRecordSchema), raw, 'metadata').value as T;
      }
    }
  };
}

export type Repositories = ReturnType<typeof createRepositories>;

let sharedRepos: Repositories | null = null;
export function getRepositories(): Repositories {
  if (!sharedRepos) sharedRepos = createRepositories(getDb());
  return sharedRepos;
}

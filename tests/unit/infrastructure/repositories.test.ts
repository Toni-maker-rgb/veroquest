import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { ProfileRepository } from '../../../src/infrastructure/repositories/profile.repository';
import { TaskRepository } from '../../../src/infrastructure/repositories/task.repository';
import { HabitLogRepository } from '../../../src/infrastructure/repositories/habit.repository';
import { ProgressEventRepository } from '../../../src/infrastructure/repositories/progress.repository';
import type { Profile } from '../../../src/domain/profile/types';
import type { Task } from '../../../src/domain/task/types';
import type { HabitLog } from '../../../src/domain/habit/types';

function uniqueName(): string {
  return 'test-repo-' + Math.random().toString(36).slice(2, 10);
}

describe('repositories', () => {
  it('ProfileRepository: CRUD и exists', async () => {
    const db = createDB(uniqueName());
    const repo = new ProfileRepository(db);
    const profile: Profile = {
      id: 'p1',
      name: 'Тест',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      isDemo: false,
      settings: { language: 'ru', theme: 'dark', weekStartsOn: 1, timezone: 'UTC' },
    };
    await repo.add(profile);
    const read = await repo.getById('p1');
    expect(read?.name).toBe('Тест');
    expect(await repo.exists('p1')).toBe(true);
    expect(await repo.exists('p9')).toBe(false);
    const all = await repo.getAll();
    expect(all.length).toBe(1);
    await db.delete();
  });

  it('TaskRepository: getByProfileId изолирует данные', async () => {
    const db = createDB(uniqueName());
    const repo = new TaskRepository(db);
    const task: Task = {
      id: 't1',
      profileId: 'p1',
      title: 'Задача',
      status: 'active',
      priority: 2,
      difficulty: 1,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    await repo.add(task);
    const mine = await repo.getByProfileId('p1');
    expect(mine.length).toBe(1);
    const other = await repo.getByProfileId('p2');
    expect(other.length).toBe(0);
    await db.delete();
  });

  it('HabitLogRepository: getByProfileIdAndDate через составной индекс', async () => {
    const db = createDB(uniqueName());
    const repo = new HabitLogRepository(db);
    const log: HabitLog = {
      id: 'hl1',
      profileId: 'p1',
      habitId: 'h1',
      localDate: '2026-01-01',
      status: 'completed',
      completedAt: '2026-01-01T08:00:00Z',
    };
    await repo.add(log);
    const found = await repo.getByProfileIdAndDate('p1', '2026-01-01');
    expect(found.length).toBe(1);
    const empty = await repo.getByProfileIdAndDate('p1', '2026-01-02');
    expect(empty.length).toBe(0);
    await db.delete();
  });

  it('ProgressEventRepository: getByIdempotencyKey', async () => {
    const db = createDB(uniqueName());
    const repo = new ProgressEventRepository(db);
    const ev = {
      id: 'e1',
      profileId: 'p1',
      entityType: 'task' as const,
      entityId: 't1',
      eventType: 'award' as const,
      points: 10,
      occurredAt: '2026-01-01T00:00:00Z',
      idempotencyKey: 'key-1',
    };
    await repo.add(ev);
    const found = await repo.getByIdempotencyKey('key-1');
    expect(found?.id).toBe('e1');
    const notFound = await repo.getByIdempotencyKey('key-999');
    expect(notFound).toBeUndefined();
    await db.delete();
  });

  it('ProgressEventRepository: дубликат по idempotencyKey отклоняется', async () => {
    const db = createDB(uniqueName());
    const repo = new ProgressEventRepository(db);
    const ev = {
      id: 'e1',
      profileId: 'p1',
      entityType: 'task' as const,
      entityId: 't1',
      eventType: 'award' as const,
      points: 10,
      occurredAt: '2026-01-01T00:00:00Z',
      idempotencyKey: 'key-dup',
    };
    await repo.add(ev);
    const dup = { ...ev, id: 'e2' };
    await expect(repo.add(dup)).rejects.toThrow();
    await db.delete();
  });
});
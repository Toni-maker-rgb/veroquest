import 'fake-indexeddb/auto';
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

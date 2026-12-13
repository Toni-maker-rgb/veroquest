import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { QuestRepository } from '../../../src/infrastructure/repositories/quest.repository';
import { GoalRepository } from '../../../src/infrastructure/repositories/goal.repository';
import { CategoryRepository } from '../../../src/infrastructure/repositories/category.repository';
import { JournalRepository } from '../../../src/infrastructure/repositories/journal.repository';
import { UserAchievementRepository } from '../../../src/infrastructure/repositories/achievement.repository';
import { SettingsRepository } from '../../../src/infrastructure/repositories/settings.repository';
import type { Quest } from '../../../src/domain/quest/types';
import type { Goal } from '../../../src/domain/goal/types';
import type { Category } from '../../../src/domain/category/types';
import type { JournalEntry } from '../../../src/domain/journal/types';

function uniqueName(): string {
  return 'test-ext-' + Math.random().toString(36).slice(2, 10);
}

describe('repositories extended', () => {
  it('QuestRepository: getByProfileIdAndStatus', async () => {
    const db = createDB(uniqueName());
    const repo = new QuestRepository(db);
    const quest: Quest = {
      id: 'q1', profileId: 'p1', title: 'Квест',
      status: 'active', difficulty: 2, rewardXp: 50,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      steps: [],
      autoComplete: false
    };
    await repo.add(quest);
    const active = await repo.getByProfileIdAndStatus('p1', 'active');
    expect(active.length).toBe(1);
    const completed = await repo.getByProfileIdAndStatus('p1', 'completed');
    expect(completed.length).toBe(0);
    await db.delete();
  });

  it('GoalRepository: CRUD и изоляция по профилю', async () => {
    const db = createDB(uniqueName());
    const repo = new GoalRepository(db);
    const goal: Goal = {
      id: 'g1',
      profileId: 'p1',
      title: 'Цель',
      cat: 'training',
      target: 100,
      unit: 'км',
      progress: 0,
      created: 20000,
      deadline: 20120,
      status: 'active',
      linked: false,
      doneAt: 0,
      updatedAt: 1767225600000
    };
    await repo.add(goal);
    expect((await repo.getById('g1'))?.title).toBe('Цель');
    expect((await repo.getByProfileId('p1')).length).toBe(1);
    expect((await repo.getByProfileId('p2')).length).toBe(0);
    await db.delete();
  });

  it('CategoryRepository: getActive исключает архивные', async () => {
    const db = createDB(uniqueName());
    const repo = new CategoryRepository(db);
    const active: Category = {
      id: 'c1', profileId: 'p1', title: 'Работа',
      isSystem: false,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z'
    };
    const archived: Category = {
      id: 'c2', profileId: 'p1', title: 'Старая',
      isSystem: false,
      createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      archivedAt: '2026-01-02T00:00:00Z'
    };
    await repo.add(active);
    await repo.add(archived);
    const result = await repo.getActive('p1');
    expect(result.length).toBe(1);
    expect(result[0].id).toBe('c1');
    await db.delete();
  });

  it('JournalRepository: getByProfileIdAndDate', async () => {
    const db = createDB(uniqueName());
    const repo = new JournalRepository(db);
    const entry: JournalEntry = {
      id: 'j1', profileId: 'p1', text: 'Заметка',
      localDate: '2026-01-15',
      createdAt: '2026-01-15T10:00:00Z', updatedAt: '2026-01-15T10:00:00Z',
      mediaIds: [], links: []
    };
    await repo.add(entry);
    const found = await repo.getByProfileIdAndDate('p1', '2026-01-15');
    expect(found.length).toBe(1);
    const empty = await repo.getByProfileIdAndDate('p1', '2026-01-16');
    expect(empty.length).toBe(0);
    await db.delete();
  });

  it('UserAchievementRepository: getByProfileIdAndCode', async () => {
    const db = createDB(uniqueName());
    const repo = new UserAchievementRepository(db);
    await repo.add({
      id: 'ua1', profileId: 'p1',
      achievementCode: 'first-step', unlockedAt: '2026-01-01T00:00:00Z'
    });
    const found = await repo.getByProfileIdAndCode('p1', 'first-step');
    expect(found?.id).toBe('ua1');
    const notFound = await repo.getByProfileIdAndCode('p1', 'nonexistent');
    expect(notFound).toBeUndefined();
    await db.delete();
  });

  it('SettingsRepository: getByProfileIdAndKey', async () => {
    const db = createDB(uniqueName());
    const repo = new SettingsRepository(db);
    await repo.add({
      id: 's1', profileId: 'p1', key: 'theme',
      value: '"dark"', updatedAt: '2026-01-01T00:00:00Z'
    });
    const found = await repo.getByProfileIdAndKey('p1', 'theme');
    expect(found?.value).toBe('"dark"');
    await db.delete();
  });
});
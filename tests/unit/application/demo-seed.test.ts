import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { ProfileService } from '../../../src/application/profile/profile-service';
import type { Task } from '../../../src/domain/task/types';

const NOW = '2026-12-13T10:00:00.000Z';

function setup() {
  const db = createDB('test-demo-seed-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new ProfileService({ db, nowISO: () => NOW, newId: () => 'p' + (++n) });
  return { db, service };
}

function task(id: string, profileId: string): Task {
  return {
    id, profileId, title: 'Задача',
    status: 'active', priority: 2, difficulty: 1,
    createdAt: NOW, updatedAt: NOW
  };
}

const SEEDED = ['tasks', 'taskEvents', 'habits', 'habitLogs', 'goals', 'journalEntries', 'progressEvents'] as const;

describe('application/demo-seed', () => {
  it('createDemo: сеет задачи, привычки, отметки, цели и записи', async () => {
    const { db, service } = setup();
    const demo = await service.createDemo();
    expect(await db.tasks.where('profileId').equals(demo.id).count()).toBe(8);
    expect(await db.habits.where('profileId').equals(demo.id).count()).toBe(3);
    expect(await db.habitLogs.where('profileId').equals(demo.id).count()).toBeGreaterThan(0);
    expect(await db.goals.where('profileId').equals(demo.id).count()).toBe(4);
    expect(await db.journalEntries.where('profileId').equals(demo.id).count()).toBe(4);
    expect(await db.progressEvents.where('profileId').equals(demo.id).count()).toBe(5);
    await db.delete();
  });

  it('createDemo: весь контент принадлежит демо-профилю', async () => {
    const { db, service } = setup();
    const main = await service.create('Основной');
    const demo = await service.createDemo();
    for (const name of SEEDED) {
      const rows = await db.table(name).where('profileId').equals(demo.id).toArray();
      expect(rows.length, name).toBeGreaterThan(0);
      expect(rows.filter((x) => x.profileId !== demo.id).length, name).toBe(0);
    }
    expect(await db.tasks.where('profileId').equals(main.id).count()).toBe(0);
    await db.delete();
  });

  it('createDemo: завершённые задачи согласованы с событиями', async () => {
    const { db, service } = setup();
    const demo = await service.createDemo();
    const done = await db.tasks.where('profileId').equals(demo.id).filter((t) => t.status === 'completed').toArray();
    const evs = await db.taskEvents.where('profileId').equals(demo.id).toArray();
    expect(evs.length).toBe(done.length);
    const ids = new Set(done.map((t) => t.id));
    for (const e of evs) expect(ids.has(e.taskId)).toBe(true);
    await db.delete();
  });

  it('resetDemo: возвращает контент после ручного удаления', async () => {
    const { db, service } = setup();
    const demo = await service.createDemo();
    const before = await db.tasks.where('profileId').equals(demo.id).count();
    await db.tasks.where('profileId').equals(demo.id).delete();
    await db.habitLogs.where('profileId').equals(demo.id).delete();
    await service.resetDemo(demo.id);
    expect(await db.tasks.where('profileId').equals(demo.id).count()).toBe(before);
    expect(await db.habitLogs.where('profileId').equals(demo.id).count()).toBeGreaterThan(0);
    await db.delete();
  });

  it('resetDemo: основной профиль не меняется ни на байт', async () => {
    const { db, service } = setup();
    const main = await service.create('Основной');
    const demo = await service.createDemo();
    await db.tasks.add(task('tm', main.id));
    const snap = async () => JSON.stringify({
      profile: await db.profiles.get(main.id),
      tasks: await db.tasks.where('profileId').equals(main.id).toArray(),
      habits: await db.habits.where('profileId').equals(main.id).toArray(),
      goals: await db.goals.where('profileId').equals(main.id).toArray(),
      journal: await db.journalEntries.where('profileId').equals(main.id).toArray()
    });
    const before = await snap();
    await service.resetDemo(demo.id);
    expect(await snap()).toBe(before);
    await db.delete();
  });

  it('детерминизм: одинаковый nowISO даёт одинаковую историю привычек', async () => {
    const a = setup();
    const b = setup();
    const da = await a.service.createDemo();
    const dbProfile = await b.service.createDemo();
    const pick = async (db: typeof a.db, id: string) =>
      (await db.habitLogs.where('profileId').equals(id).toArray())
        .map((l) => l.localDate + ':' + l.status)
        .sort();
    expect(await pick(b.db, dbProfile.id)).toEqual(await pick(a.db, da.id));
    await a.db.delete();
    await b.db.delete();
  });
});
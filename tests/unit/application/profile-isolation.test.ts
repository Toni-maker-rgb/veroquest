import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { ProfileService, PROFILE_SCOPED_TABLES } from '../../../src/application/profile/profile-service';
import type { Task, TaskEvent } from '../../../src/domain/task/types';

const NOW = '2026-12-13T10:00:00.000Z';

function setup() {
  const db = createDB('test-profile-iso-' + Math.random().toString(36).slice(2, 10));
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

// фикстура: для проверки удаления важны только индексированные поля
function taskEvent(id: string, profileId: string, taskId: string): TaskEvent {
  return {
    id, profileId, taskId,
    type: 'task_completed',
    occurredAt: NOW,
    idempotencyKey: 'k-' + id
  };
}

describe('VQ-006 · изоляция профилей', () => {
  it('сторож: каждая таблица с profileId входит в PROFILE_SCOPED_TABLES', async () => {
    const { db } = setup();
    await db.open();
    const withProfile = db.tables
      .filter((t) => t.schema.indexes.some((i) => i.keyPath === 'profileId'))
      .map((t) => t.name)
      .sort();
    expect(withProfile).toEqual([...PROFILE_SCOPED_TABLES].sort());
    await db.delete();
  });

  it('delete: taskEvents целевого профиля удаляются, чужие остаются', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await db.taskEvents.add(taskEvent('ea', a.id, 'ta'));
    await db.taskEvents.add(taskEvent('eb', b.id, 'tb'));
    await service.delete(b.id, true);
    expect((await db.taskEvents.toArray()).map((e) => e.id)).toEqual(['ea']);
    await db.delete();
  });

  it('resetDemo: ручные taskEvents демо удаляются, чужие остаются, пересев согласован', async () => {
    const { db, service } = setup();
    const main = await service.create('Основной');
    const demo = await service.createDemo();
    await db.taskEvents.add(taskEvent('em', main.id, 'tm'));
    await db.taskEvents.add(taskEvent('ed', demo.id, 'td'));
    await service.resetDemo(demo.id);
    const ids = (await db.taskEvents.toArray()).map((e) => e.id);
    expect(ids).toContain('em');
    expect(ids).not.toContain('ed');
    const demoEvents = await db.taskEvents.where('profileId').equals(demo.id).toArray();
    const demoDone = await db.tasks.where('profileId').equals(demo.id)
      .filter((t) => t.status === 'completed').toArray();
    expect(demoEvents.length).toBe(demoDone.length);
    await db.delete();
  });

  it('delete: ни в одной профильной таблице не остаётся следов профиля', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await db.tasks.add(task('ta', a.id));
    await db.tasks.add(task('tb', b.id));
    await db.taskEvents.add(taskEvent('eb', b.id, 'tb'));
    await service.delete(b.id, true);
    for (const name of PROFILE_SCOPED_TABLES) {
      expect(await db.table(name).where('profileId').equals(b.id).count(), name).toBe(0);
    }
    expect(await db.tasks.count()).toBe(1);
    await db.delete();
  });

  it('switch: правки в A сохраняются после A → B → A', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await service.update(a.id, { name: 'A-правленый', settings: { theme: 'oled', weekStartsOn: 0 } });
    await service.switch(b.id);
    await service.switch(a.id);
    const back = await db.profiles.get(a.id);
    expect(back?.name).toBe('A-правленый');
    expect(back?.settings.theme).toBe('oled');
    expect(back?.settings.weekStartsOn).toBe(0);
    expect(await db.profiles.count()).toBe(2);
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
      categories: await db.categories.where('profileId').equals(main.id).toArray()
    });
    const before = await snap();
    await service.resetDemo(demo.id);
    expect(await snap()).toBe(before);
    await db.delete();
  });
});
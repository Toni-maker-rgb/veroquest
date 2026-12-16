import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { ProfileService } from '../../../src/application/profile/profile-service';
import type { Task } from '../../../src/domain/task/types';

const NOW = '2026-12-13T10:00:00.000Z';

function setup() {
  const db = createDB('test-profile-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new ProfileService({
    db,
    nowISO: () => NOW,
    newId: () => 'p' + (++n)
  });
  return { db, service };
}

function task(id: string, profileId: string): Task {
  return {
    id, profileId, title: 'Задача',
    status: 'active', priority: 2, difficulty: 1,
    createdAt: NOW, updatedAt: NOW
  };
}

describe('application/ProfileService', () => {
  it('create: сохраняет профиль, сеет 6 категорий, делает первым активным', async () => {
    const { db, service } = setup();
    const p = await service.create('Марк');
    expect(p.name).toBe('Марк');
    expect(await db.profiles.count()).toBe(1);
    expect(await db.categories.where('profileId').equals(p.id).count()).toBe(6);
    expect(await service.getActiveProfileId()).toBe(p.id);
    await db.delete();
  });

  it('create: второй профиль не меняет активный', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    expect(await service.getActiveProfileId()).toBe(a.id);
    expect((await service.list()).length).toBe(2);
    expect(b.id).not.toBe(a.id);
    await db.delete();
  });

  it('switch: меняет только активный профиль, данные целы', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await db.tasks.add(task('t1', a.id));
    await db.tasks.add(task('t2', b.id));
    const r = await service.switch(b.id);
    expect(r).toEqual({ activeId: b.id, changed: true });
    expect(await db.tasks.count()).toBe(2);
    expect((await service.switch(b.id)).changed).toBe(false);
    await db.delete();
  });

  it('switch: неизвестный профиль отклоняется', async () => {
    const { db, service } = setup();
    await service.create('A');
    await expect(service.switch('p99')).rejects.toThrow();
    await db.delete();
  });

  it('update: переименование сохраняется', async () => {
    const { db, service } = setup();
    const p = await service.create('Старое');
    const r = await service.update(p.id, { name: 'Новое' });
    expect(r.changed).toBe(true);
    expect((await db.profiles.get(p.id))?.name).toBe('Новое');
    await db.delete();
  });

  it('archive: активный архивировать нельзя, неактивный можно', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await expect(service.archive(a.id)).rejects.toThrow();
    const r = await service.archive(b.id);
    expect(r.changed).toBe(true);
    await expect(service.switch(b.id)).rejects.toThrow();
    const back = await service.restore(b.id);
    expect(back.profile.archivedAt).toBeUndefined();
    await db.delete();
  });

  it('planDeletion: предлагает экспорт', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    const plan = await service.planDeletion(b.id);
    expect(plan.profileId).toBe(b.id);
    expect(plan.exportRecommended).toBe(true);
    expect(await db.profiles.count()).toBe(2);
    expect(a.id).toBe(await service.getActiveProfileId());
    await db.delete();
  });

  it('delete: без подтверждения отказ', async () => {
    const { db, service } = setup();
    await service.create('A');
    const b = await service.create('B');
    await expect(service.delete(b.id, false)).rejects.toThrow();
    expect(await db.profiles.count()).toBe(2);
    await db.delete();
  });

  it('delete: активный профиль удалить нельзя', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    await service.create('B');
    await expect(service.delete(a.id, true)).rejects.toThrow();
    await db.delete();
  });

  it('delete: удаляет данные только целевого профиля', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await db.tasks.add(task('ta', a.id));
    await db.tasks.add(task('tb', b.id));
    const r = await service.delete(b.id, true);
    expect(r.deleted).toBe(true);
    expect(r.activeProfileId).toBe(a.id);
    expect(await db.profiles.count()).toBe(1);
    expect(await db.tasks.count()).toBe(1);
    expect((await db.tasks.toArray())[0].profileId).toBe(a.id);
    expect(await db.categories.where('profileId').equals(b.id).count()).toBe(0);
    expect(await db.categories.where('profileId').equals(a.id).count()).toBe(6);
    await db.delete();
  });

  it('delete: цели удаляются с профилем, чужие остаются', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await db.goals.add({
      id: 'ga', profileId: a.id, title: 'Цель A', cat: 'training',
      target: 10, unit: 'км', progress: 0,
      created: 20000, deadline: 20100, status: 'active', linked: true, doneAt: 0, updatedAt: 0
    });
    await db.goals.add({
      id: 'gb', profileId: b.id, title: 'Цель B', cat: 'reading',
      target: 5, unit: 'книг', progress: 0,
      created: 20000, deadline: 20100, status: 'active', linked: true, doneAt: 0, updatedAt: 0
    });
    const r = await service.delete(b.id, true);
    expect(r.purgedTables).toContain('goals');
    expect(r.warnings).toEqual([]);
    expect((await db.goals.toArray()).map((g) => g.id)).toEqual(['ga']);
    await db.delete();
  });

  it('delete: последний профиль снимает активный, предупреждений нет', async () => {
    const { db, service } = setup();
    const a = await service.create('A');
    const b = await service.create('B');
    await service.switch(b.id);
    const r = await service.delete(a.id, true);
    expect(r.warnings).toEqual([]);
    await service.delete(b.id, true);
    expect(await service.getActiveProfileId()).toBeNull();
    await db.delete();
  });

  it('resetDemo: чистит только демо и пересеивает категории', async () => {
    const { db, service } = setup();
    const main = await service.create('Основной');
    const demo = await service.createDemo();
    expect(demo.isDemo).toBe(true);
    await db.tasks.add(task('tm', main.id));
    await db.tasks.add(task('td', demo.id));
    await expect(service.resetDemo(main.id)).rejects.toThrow();
    const r = await service.resetDemo(demo.id);
    expect(r.reseededCategories).toBe(6);
    expect(await db.tasks.where('profileId').equals(main.id).count()).toBe(1);
    expect(await db.tasks.where('profileId').equals(demo.id).count()).toBeGreaterThan(0);
    expect(await db.categories.where('profileId').equals(demo.id).count()).toBe(6);
    await db.delete();
  });
});
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { GoalService } from '../../../src/application/goal/goal-service';
import type { GoalDraft } from '../../../src/domain/goal/types';

const NOW = '2026-12-13T10:00:00.000Z';
const DAY = Math.floor(Date.parse(NOW) / 86400000);

function setup() {
  const db = createDB('test-goal-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new GoalService({ db, nowISO: () => NOW, newId: () => 'id' + (++n) });
  return { db, service };
}

const draft = (over: Partial<GoalDraft> = {}): GoalDraft => ({
  title: 'Пробежать 100 км',
  cat: 'training',
  target: 100,
  unit: 'км',
  deadline: DAY + 60,
  linked: true,
  ...over
});

describe('application/GoalService', () => {
  it('create: сохраняет цель и видно в списке профиля', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    expect(g.status).toBe('active');
    expect(g.progress).toBe(0);
    expect((await service.list('p1')).length).toBe(1);
    expect((await service.list('p2')).length).toBe(0);
    await db.delete();
  });

  it('addProgress: рост без завершения не даёт XP', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    const r = await service.addProgress(g.id, 40);
    expect(r.changed).toBe(true);
    expect(r.goal.progress).toBe(40);
    expect(r.goal.status).toBe('active');
    expect(r.totalXp).toBe(0);
    expect(await db.progressEvents.count()).toBe(0);
    await db.delete();
  });

  it('addProgress: достижение цели начисляет XP по goalReward', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    const r = await service.addProgress(g.id, 100);
    expect(r.goal.status).toBe('done');
    expect(r.totalXp).toBe(160);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('addProgress: повторное достижение не начисляет дважды', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    await service.addProgress(g.id, 100);
    const again = await service.addProgress(g.id, 10);
    expect(again.changed).toBe(false);
    expect(again.totalXp).toBe(160);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('setProgress: устанавливает абсолютное значение', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    await service.addProgress(g.id, 30);
    const r = await service.setProgress(g.id, 70);
    expect(r.goal.progress).toBe(70);
    expect(r.totalXp).toBe(0);
    await db.delete();
  });

  it('откат ниже цели отменяет начисление', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    await service.addProgress(g.id, 100);
    const r = await service.addProgress(g.id, -10);
    expect(r.goal.status).toBe('active');
    expect(r.goal.progress).toBe(90);
    expect(r.totalXp).toBe(0);
    expect(await db.progressEvents.count()).toBe(2);
    await db.delete();
  });

  it('повторное достижение после отката начисляет снова', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    await service.addProgress(g.id, 100);
    await service.addProgress(g.id, -10);
    const r = await service.addProgress(g.id, 10);
    expect(r.goal.status).toBe('done');
    expect(r.totalXp).toBe(160);
    await db.delete();
  });

  it('complete: форсирует завершение', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    const r = await service.complete(g.id);
    expect(r.goal.progress).toBe(100);
    expect(r.goal.status).toBe('done');
    expect(r.totalXp).toBe(160);
    const again = await service.complete(g.id);
    expect(again.changed).toBe(false);
    await db.delete();
  });

  it('reopen: возвращает в active и снимает XP', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    await service.complete(g.id);
    const r = await service.reopen(g.id);
    expect(r.goal.status).toBe('active');
    expect(r.totalXp).toBe(0);
    const again = await service.reopen(g.id);
    expect(again.changed).toBe(false);
    await db.delete();
  });

  it('remove: завершённая цель снимает XP перед удалением', async () => {
    const { db, service } = setup();
    const g = await service.create('p1', draft());
    await service.complete(g.id);
    const r = await service.remove(g.id);
    expect(r.removed).toBe(true);
    expect(r.totalXp).toBe(0);
    expect(await db.goals.count()).toBe(0);
    await db.delete();
  });

  it('overdueList: только active с прошедшим дедлайном', async () => {
    const { db, service } = setup();
    const past = await service.create('p1', draft({ deadline: DAY }));
    await db.goals.update(past.id, { deadline: DAY - 5 });
    await service.create('p1', draft({ title: 'Будущая', deadline: DAY + 30 }));
    const list = await service.overdueList('p1');
    expect(list.length).toBe(1);
    expect(list[0].id).toBe(past.id);
    await db.delete();
  });

  it('изоляция: XP двух профилей не смешиваются', async () => {
    const { db, service } = setup();
    const a = await service.create('p1', draft());
    const b = await service.create('p2', draft({ deadline: DAY + 10 }));
    const ra = await service.complete(a.id);
    const rb = await service.complete(b.id);
    expect(ra.totalXp).toBe(160);
    expect(rb.totalXp).toBe(60);
    await db.delete();
  });

  it('неизвестная цель отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.addProgress('g9', 10)).rejects.toThrow();
    await expect(service.complete('g9')).rejects.toThrow();
    await db.delete();
  });
});
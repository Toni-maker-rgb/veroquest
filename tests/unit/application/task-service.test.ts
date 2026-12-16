import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { TaskService } from '../../../src/application/task/task-service';
import { taskXp } from '../../../src/domain/progress/xp';
import type { TaskDraft } from '../../../src/domain/task/types';

const NOW = '2026-12-13T10:00:00.000Z';
const LATER = '2026-12-13T12:00:00.000Z';

function setup() {
  const db = createDB('test-task-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new TaskService({
    db,
    nowISO: () => NOW,
    newId: () => 'id' + (++n)
  });
  return { db, service };
}

const draft = (over: Partial<TaskDraft> = {}): TaskDraft => ({
  title: 'Задача',
  difficulty: 3,
  ...over
});

describe('application/TaskService', () => {
  it('taskXp: сложность 1..5 → 10..50, клампинг', () => {
    expect(taskXp(1)).toBe(10);
    expect(taskXp(3)).toBe(30);
    expect(taskXp(5)).toBe(50);
    expect(taskXp(0)).toBe(10);
    expect(taskXp(9)).toBe(50);
  });

  it('create: сохраняет задачу и она видна в списке профиля', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    expect(t.status).toBe('active');
    expect((await service.list('p1')).length).toBe(1);
    expect((await service.list('p2')).length).toBe(0);
    await db.delete();
  });

  it('complete: начисляет XP по сложности и повышает уровень', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft({ difficulty: 5 }));
    const r = await service.complete(t.id);
    expect(r.changed).toBe(true);
    expect(r.task.status).toBe('completed');
    expect(r.totalXp).toBe(50);
    expect(await db.taskEvents.count()).toBe(1);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('complete: повторное нажатие не начисляет XP дважды', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    const again = await service.complete(t.id);
    expect(again.changed).toBe(false);
    expect(again.totalXp).toBe(30);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('undo: возвращает задачу в active и снимает ровно начисленное', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    const r = await service.undo(t.id);
    expect(r.changed).toBe(true);
    expect(r.task.status).toBe('active');
    expect(r.totalXp).toBe(0);
    expect(await db.progressEvents.count()).toBe(2);
    await db.delete();
  });

  it('undo: повторная отмена — no-op', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    await service.undo(t.id);
    const again = await service.undo(t.id);
    expect(again.changed).toBe(false);
    expect(again.totalXp).toBe(0);
    expect(await db.progressEvents.count()).toBe(2);
    await db.delete();
  });

  it('undo → complete: XP начисляется заново, дубликата нет', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    await service.undo(t.id);
    const r = await service.complete(t.id);
    expect(r.changed).toBe(true);
    expect(r.totalXp).toBe(30);
    await db.delete();
  });

  it('повторяющаяся daily: два дня — два независимых начисления', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft({ recurrence: { kind: 'daily' } }));
    const a = await service.complete(t.id, '2026-12-13');
    const b = await service.complete(t.id, '2026-12-14');
    expect(a.totalXp).toBe(30);
    expect(b.totalXp).toBe(60);
    expect(b.task.status).toBe('active');
    const dup = await service.complete(t.id, '2026-12-13');
    expect(dup.changed).toBe(false);
    expect(dup.totalXp).toBe(60);
    await db.delete();
  });

  it('повторяющаяся: отмена одного дня не трогает другой', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft({ recurrence: { kind: 'daily' } }));
    await service.complete(t.id, '2026-12-13');
    await service.complete(t.id, '2026-12-14');
    const r = await service.undo(t.id, '2026-12-13');
    expect(r.totalXp).toBe(30);
    await db.delete();
  });

  it('archive: блокирует выполнение, история начислений сохраняется', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    const arch = await service.archive(t.id);
    expect(arch.task.status).toBe('archived');
    const blocked = await service.complete(t.id);
    expect(blocked.changed).toBe(false);
    expect(blocked.totalXp).toBe(30);
    await db.delete();
  });

  it('cancel: отменённая задача не выполняется и не даёт XP', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    const c = await service.cancel(t.id);
    expect(c.task.status).toBe('cancelled');
    const r = await service.complete(t.id);
    expect(r.changed).toBe(false);
    expect(r.totalXp).toBe(0);
    await db.delete();
  });

  it('изоляция: XP двух профилей не смешиваются', async () => {
    const { db, service } = setup();
    const a = await service.create('p1', draft({ difficulty: 5 }));
    const b = await service.create('p2', draft({ difficulty: 1 }));
    await service.complete(a.id);
    await service.complete(b.id);
    expect((await service.progressOf('p1')).totalXp).toBe(50);
    expect((await service.progressOf('p2')).totalXp).toBe(10);
    await db.delete();
  });

  it('edit: переименование сохраняется', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    const r = await service.edit(t.id, { title: 'Новое имя' });
    expect(r.changed).toBe(true);
    expect((await db.tasks.get(t.id))?.title).toBe('Новое имя');
    await db.delete();
  });

  it('уровень растёт по формуле Progress Engine', async () => {
    const { db, service } = setup();
    for (let i = 0; i < 3; i++) {
      const t = await service.create('p1', draft({ difficulty: 5 }));
      await service.complete(t.id);
    }
    const p = await service.progressOf('p1');
    expect(p.totalXp).toBe(150);
    expect(p.level).toBe(2);
    await db.delete();
  });
    it('remove: задача удалена, история начислений и XP сохраняются', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    const r = await service.remove(t.id);
    expect(r.removed).toBe(true);
    expect(r.totalXp).toBe(30);
    expect(await db.tasks.count()).toBe(0);
    expect(await db.taskEvents.count()).toBe(1);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('remove: неизвестная задача отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.remove('nope')).rejects.toThrow();
    await db.delete();
  });

  it('undo после повторного выполнения снимает новое начисление, а не старое', async () => {
    const { db, service } = setup();
    const t = await service.create('p1', draft());
    await service.complete(t.id);
    await service.undo(t.id);
    await service.complete(t.id);
    const r = await service.undo(t.id);
    expect(r.changed).toBe(true);
    expect(r.task.status).toBe('active');
    expect(r.totalXp).toBe(0);
       expect(await db.progressEvents.count()).toBe(4);
    await db.delete();
  });
});
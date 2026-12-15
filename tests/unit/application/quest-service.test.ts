import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { QuestService } from '../../../src/application/quest/quest-service';
import type { QuestDraft } from '../../../src/domain/quest/types';
import type { Task } from '../../../src/domain/task/types';

const NOW = '2026-12-13T10:00:00.000Z';
const PAST = '2026-12-01T10:00:00.000Z';

function setup() {
  const db = createDB('test-quest-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new QuestService({ db, nowISO: () => NOW, newId: () => 'id' + (++n) });
  return { db, service };
}

const draft = (over: Partial<QuestDraft> = {}): QuestDraft => ({
  title: 'Квест',
  difficulty: 2,
  rewardXp: 50,
  steps: [{ id: 's1', title: 'Шаг 1' }, { id: 's2', title: 'Шаг 2' }],
  ...over
});

function doneTask(id: string, profileId: string): Task {
  return {
    id, profileId, title: 'Связанная',
    status: 'completed', priority: 2, difficulty: 1,
    createdAt: NOW, updatedAt: NOW, completedAt: NOW
  };
}

describe('application/QuestService', () => {
  it('create: статус available, шаги без отметок', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    expect(q.status).toBe('available');
    expect(q.steps.length).toBe(2);
    expect(q.steps[0].completedAt).toBeUndefined();
    expect((await service.list('p1')).length).toBe(1);
    expect((await service.list('p2')).length).toBe(0);
    await db.delete();
  });

  it('start: available → active, повтор no-op', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    const r = await service.start(q.id);
    expect(r.changed).toBe(true);
    expect(r.quest.status).toBe('active');
    expect(r.awarded).toBe(false);
    expect((await service.start(q.id)).changed).toBe(false);
    await db.delete();
  });

  it('completeStep: только в active, XP не даёт', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    const blocked = await service.completeStep(q.id, 's1');
    expect(blocked.changed).toBe(false);
    await service.start(q.id);
    const r = await service.completeStep(q.id, 's1');
    expect(r.changed).toBe(true);
    expect(r.totalXp).toBe(0);
    expect((await service.completeStep(q.id, 's1')).changed).toBe(false);
    await db.delete();
  });

  it('complete: требует все шаги, начисляет rewardXp один раз', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    await service.start(q.id);
    await service.completeStep(q.id, 's1');
    expect(await service.canComplete(q.id)).toBe(false);
    const early = await service.complete(q.id);
    expect(early.changed).toBe(false);
    expect(early.totalXp).toBe(0);
    await service.completeStep(q.id, 's2');
    expect(await service.canComplete(q.id)).toBe(true);
    const r = await service.complete(q.id);
    expect(r.changed).toBe(true);
    expect(r.awarded).toBe(true);
    expect(r.totalXp).toBe(50);
    const again = await service.complete(q.id);
    expect(again.changed).toBe(false);
    expect(again.totalXp).toBe(50);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('undoStep: снимает отметку, после завершения недоступен', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    await service.start(q.id);
    await service.completeStep(q.id, 's1');
    const back = await service.undoStep(q.id, 's1');
    expect(back.changed).toBe(true);
    expect(back.quest.steps[0].completedAt).toBeUndefined();
    await service.completeStep(q.id, 's1');
    await service.completeStep(q.id, 's2');
    await service.complete(q.id);
    const locked = await service.undoStep(q.id, 's1');
    expect(locked.changed).toBe(false);
    expect(locked.totalXp).toBe(50);
    await db.delete();
  });

  it('cancel: без награды, завершённый отменить нельзя', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    await service.start(q.id);
    const r = await service.cancel(q.id);
    expect(r.quest.status).toBe('failed');
    expect(r.totalXp).toBe(0);
    const q2 = await service.create('p1', draft({ title: 'Второй' }));
    await service.start(q2.id);
    await service.completeStep(q2.id, 's1');
    await service.completeStep(q2.id, 's2');
    await service.complete(q2.id);
    const locked = await service.cancel(q2.id);
    expect(locked.changed).toBe(false);
    expect(locked.totalXp).toBe(50);
    await db.delete();
  });

  it('expireDue: активный с прошедшим endsAt → failed', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft({ endsAt: PAST }));
    await service.start(q.id);
    const count = await service.expireDue('p1');
    expect(count).toBe(1);
    expect((await db.quests.get(q.id))?.status).toBe('failed');
    expect(await service.expireDue('p1')).toBe(0);
    await db.delete();
  });

  it('syncTasks: autoComplete закрывает шаги и завершает квест', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft({
      autoComplete: true,
      steps: [{ id: 's1', title: 'Шаг 1', linkedTaskId: 't1' }, { id: 's2', title: 'Шаг 2', linkedTaskId: 't2' }]
    }));
    await service.start(q.id);
    await db.tasks.add(doneTask('t1', 'p1'));
    const partial = await service.syncTasks('p1');
    expect(partial.updated).toBe(1);
    expect(partial.completed).toBe(0);
    expect(partial.totalXp).toBe(0);
    await db.tasks.add(doneTask('t2', 'p1'));
    const full = await service.syncTasks('p1');
    expect(full.completed).toBe(1);
    expect(full.totalXp).toBe(50);
    const again = await service.syncTasks('p1');
    expect(again.updated).toBe(0);
    expect(again.totalXp).toBe(50);
    await db.delete();
  });

  it('syncTasks: без autoComplete не трогает шаги', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft({
      steps: [{ id: 's1', title: 'Шаг 1', linkedTaskId: 't1' }]
    }));
    await service.start(q.id);
    await db.tasks.add(doneTask('t1', 'p1'));
    const r = await service.syncTasks('p1');
    expect(r.updated).toBe(0);
    expect(r.totalXp).toBe(0);
    await db.delete();
  });

  it('edit: правка активного, завершённый заблокирован', async () => {
    const { db, service } = setup();
    const q = await service.create('p1', draft());
    await service.start(q.id);
    const r = await service.edit(q.id, { title: 'Новое имя' });
    expect(r.changed).toBe(true);
    expect(r.quest.title).toBe('Новое имя');
    await service.completeStep(q.id, 's1');
    await service.completeStep(q.id, 's2');
    await service.complete(q.id);
    const locked = await service.edit(q.id, { title: 'Ещё' });
    expect(locked.changed).toBe(false);
    await db.delete();
  });

  it('createFromTemplate: создаёт квест с шагами шаблона', async () => {
    const { db, service } = setup();
    const q = await service.createFromTemplate('p1', 'tpl-deep-work');
    expect(q.steps.length).toBe(3);
    expect(q.rewardXp).toBe(120);
    expect(q.status).toBe('available');
    const ids = new Set(q.steps.map((s) => s.id));
    expect(ids.size).toBe(3);
    await expect(service.createFromTemplate('p1', 'nope')).rejects.toThrow();
    await db.delete();
  });

  it('history: только завершённые и провалены', async () => {
    const { db, service } = setup();
    const a = await service.create('p1', draft({ title: 'A' }));
    await service.start(a.id);
    await service.completeStep(a.id, 's1');
    await service.completeStep(a.id, 's2');
    await service.complete(a.id);
    const b = await service.create('p1', draft({ title: 'B' }));
    await service.cancel(b.id);
    await service.create('p1', draft({ title: 'C' }));
    const h = await service.history('p1');
    expect(h.length).toBe(2);
    expect(h.every((q) => q.status === 'completed' || q.status === 'failed')).toBe(true);
    await db.delete();
  });

  it('изоляция: XP двух профилей не смешиваются', async () => {
    const { db, service } = setup();
    const a = await service.create('p1', draft({ rewardXp: 50 }));
    const b = await service.create('p2', draft({ rewardXp: 30 }));
    for (const [q, xp] of [[a, 50], [b, 30]] as const) {
      await service.start(q.id);
      await service.completeStep(q.id, 's1');
      await service.completeStep(q.id, 's2');
      const r = await service.complete(q.id);
      expect(r.totalXp).toBe(xp);
    }
    await db.delete();
  });

  it('неизвестный квест отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.start('q9')).rejects.toThrow();
    await expect(service.complete('q9')).rejects.toThrow();
    await db.delete();
  });
});
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { HabitService } from '../../../src/application/habit/habit-service';
import { habitXp } from '../../../src/domain/progress/xp';
import type { HabitDraft } from '../../../src/domain/habit/types';

const TODAY = '2026-12-13';

async function setup() {
  const db = createDB('test-habit-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new HabitService({
    db,
    nowISO: () => TODAY + 'T10:00:00.000Z',
    newId: () => 'id' + (++n)
  });
  const settings = { language: 'ru' as const, theme: 'dark' as const, weekStartsOn: 1 as const, timezone: 'UTC' };
  await db.profiles.bulkAdd([
    { id: 'p1', name: 'P1', createdAt: TODAY + 'T00:00:00.000Z', updatedAt: TODAY + 'T00:00:00.000Z', isDemo: false, settings },
    { id: 'p2', name: 'P2', createdAt: TODAY + 'T00:00:00.000Z', updatedAt: TODAY + 'T00:00:00.000Z', isDemo: false, settings }
  ]);
  return { db, service };
}

const draft = (over: Partial<HabitDraft> = {}): HabitDraft => ({
  title: 'Вода',
  frequency: { kind: 'daily' },
  targetPerDay: 1,
  ...over
});

describe('application/HabitService', () => {
  it('habitXp: 10 за день', () => {
    expect(habitXp()).toBe(10);
  });

  it('create: сохраняет и видно в списке', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    expect((await service.list('p1')).length).toBe(1);
    expect((await service.list('p2')).length).toBe(0);
    await db.delete();
  });

  it('complete: начисляет 10 XP и стартует серию', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    const r = await service.complete(h.id, TODAY);
    expect(r.changed).toBe(true);
    expect(r.completionsToday).toBe(1);
    expect(r.totalXp).toBe(10);
    expect(r.streak.current).toBe(1);
    expect(await db.habitLogs.count()).toBe(1);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('complete: при targetPerDay=1 повтор не начисляет XP', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    await service.complete(h.id, TODAY);
    const again = await service.complete(h.id, TODAY);
    expect(again.changed).toBe(false);
    expect(again.totalXp).toBe(10);
    await db.delete();
  });

  it('complete: при targetPerDay=3 каждое выполнение даёт XP', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft({ targetPerDay: 3 }));
    const a = await service.complete(h.id, TODAY);
    const b = await service.complete(h.id, TODAY);
    const c = await service.complete(h.id, TODAY);
    expect(a.totalXp).toBe(10);
    expect(b.totalXp).toBe(20);
    expect(c.totalXp).toBe(30);
    expect(c.completionsToday).toBe(3);
    const blocked = await service.complete(h.id, TODAY);
    expect(blocked.changed).toBe(false);
    expect(blocked.totalXp).toBe(30);
    await db.delete();
  });

  it('complete: не по расписанию — отказ', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft({ frequency: { kind: 'weekdays', days: [1] } }));
    const r = await service.complete(h.id, '2026-12-13');
    expect(r.changed).toBe(false);
    expect(r.totalXp).toBe(0);
    await db.delete();
  });

  it('complete: архивная привычка не выполняется', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    await service.archive(h.id);
    const r = await service.complete(h.id, TODAY);
    expect(r.changed).toBe(false);
    expect(r.totalXp).toBe(0);
    await db.delete();
  });

  it('undo: снимает последнюю отметку и XP', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    await service.complete(h.id, TODAY);
    const r = await service.undo(h.id, TODAY);
    expect(r.changed).toBe(true);
    expect(r.completionsToday).toBe(0);
    expect(r.totalXp).toBe(0);
    expect(r.streak.current).toBe(0);
    await db.delete();
  });

  it('undo → complete: начисление возобновляется с новым ключом', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    await service.complete(h.id, TODAY);
    await service.undo(h.id, TODAY);
    const r = await service.complete(h.id, TODAY);
    expect(r.changed).toBe(true);
    expect(r.totalXp).toBe(10);
    expect(await db.progressEvents.count()).toBe(3); // award, reversal, award#2
    await db.delete();
  });

  it('skip: один раз, повторно отказ', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    const r = await service.skip(h.id, TODAY, 'Устал');
    expect(r.changed).toBe(true);
    expect(r.completionsToday).toBe(0);
    const again = await service.skip(h.id, TODAY);
    expect(again.changed).toBe(false);
    await db.delete();
  });

  it('skip + complete в один день: complete отказ, есть уже запись', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    await service.skip(h.id, TODAY);
    const r = await service.complete(h.id, TODAY);
    expect(r.changed).toBe(true);
    expect(r.totalXp).toBe(10);
    await db.delete();
  });

  it('серия: два дня подряд → 2', async () => {
    const { db, service } = await setup();
    // Создаём привычку с createdAt в прошлом, чтобы вчера был в диапазоне
    const h = await service.create('p1', draft());
    await db.habits.update(h.id, { createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' });
    await service.complete(h.id, '2026-12-12');
    const r = await service.complete(h.id, '2026-12-13');
    expect(r.streak.current).toBe(2);
    await db.delete();
  });

  it('изоляция: XP двух профилей не смешиваются', async () => {
    const { db, service } = await setup();
    const a = await service.create('p1', draft());
    const b = await service.create('p2', draft());
    await service.complete(a.id, TODAY);
    await service.complete(b.id, TODAY);
    const ra = await service.complete(a.id, '2026-12-14');
    const rb = await service.complete(b.id, '2026-12-14');
    expect(ra.totalXp).toBe(20);
    expect(rb.totalXp).toBe(20);
    await db.delete();
  });

  it('edit + archive + unarchive', async () => {
    const { db, service } = await setup();
    const h = await service.create('p1', draft());
    const edited = await service.edit(h.id, { title: 'Чай' });
    expect(edited.title).toBe('Чай');
    const archived = await service.archive(h.id);
    expect(archived.archivedAt).toBeDefined();
    const back = await service.unarchive(h.id);
    expect(back.archivedAt).toBeUndefined();
    await db.delete();
  });
});
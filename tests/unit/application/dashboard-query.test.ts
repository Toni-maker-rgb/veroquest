import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { buildDashboard } from '../../../src/application/queries/dashboard-query';
import { createProfile } from '../../../src/domain/profile/profile';
import { createHabit } from '../../../src/domain/habit/habit';
import type { Task, TaskEvent } from '../../../src/domain/task/types';
import type { HabitLog } from '../../../src/domain/habit/types';
import type { ProgressEvent } from '../../../src/domain/progress/types';

const NOW = '2026-12-13T10:00:00.000Z';
const TODAY = '2026-12-13';
const YESTERDAY = '2026-12-12T10:00:00.000Z';

function newDb() {
  return createDB('test-dash-' + Math.random().toString(36).slice(2, 10));
}

async function seedProfile(db: ReturnType<typeof newDb>, timezone?: string) {
  const p = createProfile('p1', { name: 'Марк', settings: timezone ? { timezone } : undefined }, NOW);
  await db.profiles.add(p);
  return p;
}

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id, profileId: 'p1', title: 'Задача ' + id,
    status: 'active', priority: 2, difficulty: 1,
    createdAt: NOW, updatedAt: NOW,
    ...over
  };
}

function award(id: string, points: number, iso: string = NOW): ProgressEvent {
  return {
    id, profileId: 'p1', entityType: 'task', entityId: 't1',
    eventType: 'award', points, occurredAt: iso, idempotencyKey: 'k:' + id
  };
}

function log(id: string, habitId: string, localDate: string): HabitLog {
  return { id, profileId: 'p1', habitId, localDate, status: 'completed', completedAt: NOW };
}

describe('application/DashboardQuery', () => {
  it('неизвестный профиль отклоняется', async () => {
    const db = newDb();
    await expect(buildDashboard(db, 'p9', NOW)).rejects.toThrow();
    await db.delete();
  });

  it('пустой профиль: уровень 1, XP 0, индекс 1000, пустые списки', async () => {
    const db = newDb();
    await seedProfile(db);
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.profileName).toBe('Марк');
    expect(v.localDate).toBe(TODAY);
    expect(v.totalXp).toBe(0);
    expect(v.level.level).toBe(1);
    expect(v.indexValue).toBe(1000);
    expect(v.streak.current).toBe(0);
    expect(v.tasks).toEqual([]);
    expect(v.habits).toEqual([]);
    expect(v.totals).toEqual({ tasksActive: 0, tasksDoneToday: 0, habitsScheduled: 0, habitsDoneToday: 0 });
    await db.delete();
  });

  it('начисление сегодня поднимает XP, серию и индекс', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.progressEvents.add(award('a1', 30));
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.totalXp).toBe(30);
    expect(v.streak.current).toBe(1);
    expect(v.indexValue).toBe(1030);
    await db.delete();
  });

  it('разовая задача, выполненная сегодня, помечается doneToday', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.tasks.add(task('t1', { status: 'completed', completedAt: NOW }));
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.tasks[0].doneToday).toBe(true);
    expect(v.totals.tasksDoneToday).toBe(1);
    expect(v.totals.tasksActive).toBe(0);
    await db.delete();
  });

  it('разовая задача, выполненная вчера, сегодня не считается выполненной', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.tasks.add(task('t1', { status: 'completed', completedAt: YESTERDAY }));
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.tasks[0].doneToday).toBe(false);
    expect(v.totals.tasksDoneToday).toBe(0);
    await db.delete();
  });

  it('повторяющаяся: событие дня даёт doneToday, отмена события снимает его', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.tasks.add(task('t2', { recurrence: { kind: 'daily' } }));
    const ev: TaskEvent = {
      id: 'e1', profileId: 'p1', taskId: 't2', type: 'task_completed',
      occurredAt: NOW, idempotencyKey: 'task:t2:' + TODAY
    };
    await db.taskEvents.add(ev);
    const before = await buildDashboard(db, 'p1', NOW);
    expect(before.tasks[0].scheduledToday).toBe(true);
    expect(before.tasks[0].doneToday).toBe(true);

    await db.taskEvents.add({
      id: 'e2', profileId: 'p1', taskId: 't2', type: 'task_completion_reversed',
      occurredAt: NOW, idempotencyKey: 'reversal:e1', reversalOf: 'e1'
    });
    const after = await buildDashboard(db, 'p1', NOW);
    expect(after.tasks[0].doneToday).toBe(false);
    await db.delete();
  });

  it('просроченная active видна как overdue, отменённая скрыта', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.tasks.add(task('t1', { dueAt: YESTERDAY }));
    await db.tasks.add(task('t2', { status: 'cancelled', dueAt: YESTERDAY }));
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.tasks.map((t) => t.id)).toEqual(['t1']);
    expect(v.tasks[0].overdue).toBe(true);
    await db.delete();
  });

  it('привычка: отметка сегодня даёт doneToday и серию 1', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.habits.add(createHabit('h1', 'p1', { title: 'Вода', frequency: { kind: 'daily' } }, NOW));
    await db.habitLogs.add(log('l1', 'h1', TODAY));
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.habits[0].completionsToday).toBe(1);
    expect(v.habits[0].doneToday).toBe(true);
    expect(v.habits[0].streakCurrent).toBe(1);
    expect(v.totals.habitsScheduled).toBe(1);
    expect(v.totals.habitsDoneToday).toBe(1);
    await db.delete();
  });

  it('архивная привычка исключается', async () => {
    const db = newDb();
    await seedProfile(db);
    const h = createHabit('h1', 'p1', { title: 'Старая', frequency: { kind: 'daily' } }, NOW);
    await db.habits.add({ ...h, archivedAt: NOW });
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.habits).toEqual([]);
    await db.delete();
  });

  it('часовой пояс профиля задаёт якорь сегодня', async () => {
    const db = newDb();
    await seedProfile(db, 'Europe/Moscow');
    const v = await buildDashboard(db, 'p1', '2026-12-13T22:30:00.000Z');
    expect(v.localDate).toBe('2026-12-14');
    await db.delete();
  });

  it('изоляция: чужие задачи и начисления не попадают', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.tasks.add(task('t1'));
    await db.tasks.add(task('t9', { profileId: 'p2' }));
    await db.progressEvents.add(award('a1', 30));
    await db.progressEvents.add({ ...award('a2', 500), profileId: 'p2', idempotencyKey: 'k:a2' });
    const v = await buildDashboard(db, 'p1', NOW);
    expect(v.tasks.map((t) => t.id)).toEqual(['t1']);
    expect(v.totalXp).toBe(30);
    await db.delete();
  });

  it('детерминизм: одинаковые данные дают одинаковый результат', async () => {
    const db = newDb();
    await seedProfile(db);
    await db.tasks.add(task('t1'));
    await db.progressEvents.add(award('a1', 30));
    const a = await buildDashboard(db, 'p1', NOW);
    const b = await buildDashboard(db, 'p1', NOW);
    expect(a).toEqual(b);
    await db.delete();
  });
});
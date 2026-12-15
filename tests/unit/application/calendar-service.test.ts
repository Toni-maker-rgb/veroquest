import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { CalendarService } from '../../../src/application/calendar/calendar-service';
import { createProfile } from '../../../src/domain/profile/profile';
import { createTask } from '../../../src/domain/task/task';
import { createHabit } from '../../../src/domain/habit/habit';
import type { HabitLog } from '../../../src/domain/habit/types';
import type { JournalEntry } from '../../../src/domain/journal/types';

const NOW = '2026-12-13T10:00:00.000Z';

function setup() {
  const db = createDB('test-cal-svc-' + Math.random().toString(36).slice(2, 10));
  const service = new CalendarService({ db, nowISO: () => NOW });
  return { db, service };
}

async function seedProfile(db: ReturnType<typeof setup>['db']) {
  const p = createProfile('p1', { name: 'Тест' }, NOW);
  await db.profiles.add(p);
  return p;
}

describe('application/CalendarService', () => {
  it('неизвестный профиль отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.getMonthView('p9', 2026, 11)).rejects.toThrow();
    await db.delete();
  });

  it('пустой месяц: сетка есть, активности нет', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const view = await service.getMonthView('p1', 2026, 11);
    expect(view.grid.cells.length).toBe(42);
    expect(view.grid.daysInMonth).toBe(31);
    expect(view.summary.totalActivities).toBe(0);
    expect(view.summary.activeDays).toBe(0);
    await db.delete();
  });

  it('выполненная задача попадает в активность дня', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const t = createTask('t1', 'p1', { title: 'Задача', difficulty: 1 }, NOW);
    await db.tasks.add({ ...t, status: 'completed', completedAt: NOW });
    const view = await service.getMonthView('p1', 2026, 11);
    const day = view.days.get('2026-12-13');
    expect(day?.tasks).toBe(1);
    expect(view.summary.totalTasks).toBe(1);
    expect(view.summary.activeDays).toBe(1);
    await db.delete();
  });

  it('привычка completed попадает в активность', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const h = createHabit('h1', 'p1', { title: 'Вода', frequency: { kind: 'daily' } }, NOW);
    await db.habits.add(h);
    const log: HabitLog = {
      id: 'l1', profileId: 'p1', habitId: 'h1',
      localDate: '2026-12-13', status: 'completed', completedAt: NOW
    };
    await db.habitLogs.add(log);
    const view = await service.getMonthView('p1', 2026, 11);
    expect(view.days.get('2026-12-13')?.habits).toBe(1);
    await db.delete();
  });

  it('заметка журнала попадает в активность', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const entry: JournalEntry = {
      id: 'j1', profileId: 'p1', text: 'Заметка',
      localDate: '2026-12-13',
      createdAt: NOW, updatedAt: NOW,
      mediaIds: [], links: []
    };
    await db.journalEntries.add(entry);
    const view = await service.getMonthView('p1', 2026, 11);
    expect(view.days.get('2026-12-13')?.journalEntries).toBe(1);
    await db.delete();
  });

  it('getDayView: возвращает задачи, привычки, журнал за день', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const t = createTask('t1', 'p1', { title: 'Задача дня', difficulty: 1 }, NOW);
    await db.tasks.add({ ...t, status: 'completed', completedAt: NOW });
    const h = createHabit('h1', 'p1', { title: 'Вода', frequency: { kind: 'daily' } }, NOW);
    await db.habits.add(h);
    await db.habitLogs.add({
      id: 'l1', profileId: 'p1', habitId: 'h1',
      localDate: '2026-12-13', status: 'completed', completedAt: NOW
    });
    await db.journalEntries.add({
      id: 'j1', profileId: 'p1', text: 'Заметка дня',
      localDate: '2026-12-13', createdAt: NOW, updatedAt: NOW,
      mediaIds: [], links: []
    });
    const day = await service.getDayView('p1', '2026-12-13');
    expect(day.summary.total).toBe(3);
    expect(day.tasks.length).toBe(1);
    expect(day.tasks[0].title).toBe('Задача дня');
    expect(day.habits.length).toBe(1);
    expect(day.habits[0].title).toBe('Вода');
    expect(day.journal.length).toBe(1);
    expect(day.journal[0].text).toBe('Заметка дня');
    await db.delete();
  });

  it('изоляция: чужие данные не попадают', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const t = createTask('t1', 'p2', { title: 'Чужая', difficulty: 1 }, NOW);
    await db.tasks.add({ ...t, status: 'completed', completedAt: NOW });
    const view = await service.getMonthView('p1', 2026, 11);
    expect(view.summary.totalActivities).toBe(0);
    await db.delete();
  });

  it('weekStartsOn из профиля влияет на сетку', async () => {
    const { db, service } = setup();
    const p = createProfile('p1', { name: 'Тест', settings: { weekStartsOn: 0 } }, NOW);
    await db.profiles.add(p);
    const view = await service.getMonthView('p1', 2026, 11);
    expect(view.grid.weekStartsOn).toBe(0);
    await db.delete();
  });

  it('детерминизм: одинаковые данные дают одинаковый результат', async () => {
    const { db, service } = setup();
    await seedProfile(db);
    const t = createTask('t1', 'p1', { title: 'Задача', difficulty: 1 }, NOW);
    await db.tasks.add({ ...t, status: 'completed', completedAt: NOW });
    const a = await service.getMonthView('p1', 2026, 11);
    const b = await service.getMonthView('p1', 2026, 11);
    expect(a.summary).toEqual(b.summary);
    expect(a.grid.cells.length).toBe(b.grid.cells.length);
    await db.delete();
  });
});
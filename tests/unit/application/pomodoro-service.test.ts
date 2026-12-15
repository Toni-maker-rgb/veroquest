import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { PomodoroService } from '../../../src/application/pomodoro/pomodoro-service';
import { createProfile } from '../../../src/domain/profile/profile';

const T0 = '2026-12-13T10:00:00.000Z';
const T25 = '2026-12-13T10:25:00.000Z';
const T10 = '2026-12-13T10:10:00.000Z';

function setup(startAt: string = T0) {
  const db = createDB('test-pomo-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  let clock = startAt;
  const service = new PomodoroService({
    db,
    nowISO: () => clock,
    newId: () => 'id' + (++n)
  });
  return { db, service, setClock: (t: string) => { clock = t; } };
}

async function seed(db: ReturnType<typeof setup>['db'], id = 'p1') {
  await db.profiles.add(createProfile(id, { name: 'Тест' }, T0));
}

describe('application/PomodoroService', () => {
  it('getSettings: дефолт 25/5/15, цикл 4', async () => {
    const { db, service } = setup();
    await seed(db);
    const s = await service.getSettings('p1');
    expect(s.focusMinutes).toBe(25);
    expect(s.longBreakEvery).toBe(4);
    await db.delete();
  });

  it('updateSettings: сохраняет и валидирует', async () => {
    const { db, service } = setup();
    await seed(db);
    const s = await service.updateSettings('p1', { focusMinutes: 50 });
    expect(s.focusMinutes).toBe(50);
    expect((await service.getSettings('p1')).focusMinutes).toBe(50);
    await expect(service.updateSettings('p1', { focusMinutes: 0 })).rejects.toThrow();
    expect((await service.getSettings('p1')).focusMinutes).toBe(50);
    await db.delete();
  });

  it('start: создаёт focus, повтор отклоняется', async () => {
    const { db, service } = setup();
    await seed(db);
    const r = await service.start('p1');
    expect(r.changed).toBe(true);
    expect(r.session?.mode).toBe('focus');
    expect(r.session?.plannedSeconds).toBe(1500);
    const again = await service.start('p1');
    expect(again.changed).toBe(false);
    expect(await db.pomodoroSessions.count()).toBe(1);
    await db.delete();
  });

  it('complete: focus даёт XP по минутам', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T25);
    const r = await service.complete('p1');
    expect(r.changed).toBe(true);
    expect(r.awarded).toBe(true);
    expect(r.totalXp).toBe(25);
    expect(r.session?.status).toBe('completed');
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('complete: перерыв не даёт XP', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1', 'short-break');
    setClock(T10);
    const r = await service.complete('p1');
    expect(r.changed).toBe(true);
    expect(r.awarded).toBe(false);
    expect(r.totalXp).toBe(0);
    expect(await db.progressEvents.count()).toBe(0);
    await db.delete();
  });

  it('complete: повтор без активной сессии — no-op', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T25);
    await service.complete('p1');
    const again = await service.complete('p1');
    expect(again.changed).toBe(false);
    expect(again.totalXp).toBe(25);
    expect(await db.progressEvents.count()).toBe(1);
    await db.delete();
  });

  it('interrupt: фиксирует время, XP не даёт', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T10);
    const r = await service.interrupt('p1');
    expect(r.changed).toBe(true);
    expect(r.awarded).toBe(false);
    expect(r.session?.status).toBe('interrupted');
    expect(r.session?.actualSeconds).toBe(600);
    expect(r.totalXp).toBe(0);
    await db.delete();
  });

  it('tick: до истечения no-op, после — автозавершение', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T10);
    const early = await service.tick('p1');
    expect(early.changed).toBe(false);
    expect(early.totalXp).toBe(0);
    setClock(T25);
    const due = await service.tick('p1');
    expect(due.changed).toBe(true);
    expect(due.totalXp).toBe(25);
    await db.delete();
  });

  it('восстановление: сессия без endedAt видна после пересоздания сервиса', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T10);

    let n = 100;
    const revived = new PomodoroService({
      db,
      nowISO: () => T10,
      newId: () => 'rev' + (++n)
    });
    const active = await revived.getActive('p1');
    expect(active).not.toBeNull();
    const timer = await revived.getTimer('p1');
    expect(timer?.remaining).toBe(900);
    expect(timer?.running).toBe(true);
    await db.delete();
  });

  it('nextMode: после 4 focus предлагает long-break', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.updateSettings('p1', { focusMinutes: 1, shortBreakMinutes: 1, longBreakMinutes: 1 });
    for (let i = 0; i < 4; i++) {
      setClock('2026-12-13T1' + i + ':00:00.000Z');
      await service.start('p1', 'focus');
      setClock('2026-12-13T1' + i + ':01:00.000Z');
      const r = await service.complete('p1');
      if (i < 3) expect(r.nextMode).toBe('short-break');
      else expect(r.nextMode).toBe('long-break');
    }
    await db.delete();
  });

  it('stats: только завершённые focus за день', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T25);
    await service.complete('p1');
    await service.start('p1', 'focus');
    setClock('2026-12-13T10:30:00.000Z');
    await service.interrupt('p1');
    const st = await service.stats('p1');
    expect(st.sessions).toBe(1);
    expect(st.minutes).toBe(25);
    expect(st.interrupted).toBe(1);
    await db.delete();
  });

  it('history: только завершённые, свежие первыми', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    await service.start('p1');
    setClock(T25);
    await service.complete('p1');
    await service.start('p1', 'short-break');
    const h = await service.history('p1');
    expect(h.length).toBe(1);
    expect(h[0].mode).toBe('focus');
    await db.delete();
  });

  it('state: собирает настройки, таймер, статистику', async () => {
    const { db, service, setClock } = setup();
    await seed(db);
    const empty = await service.state('p1');
    expect(empty.active).toBeNull();
    expect(empty.timer).toBeNull();
    expect(empty.stats.sessions).toBe(0);
    await service.start('p1');
    setClock(T10);
    const running = await service.state('p1');
    expect(running.active).not.toBeNull();
    expect(running.timer?.remaining).toBe(900);
    await db.delete();
  });

  it('изоляция: сессии и XP двух профилей не смешиваются', async () => {
    const { db, service, setClock } = setup();
    await seed(db, 'p1');
    await seed(db, 'p2');
    await service.start('p1');
    setClock(T25);
    await service.complete('p1');
    await service.start('p2');
    setClock('2026-12-13T10:50:00.000Z');
    const r = await service.complete('p2');
    expect(r.totalXp).toBe(25);
    expect((await service.stats('p1')).sessions).toBe(1);
    expect((await service.stats('p2')).sessions).toBe(1);
    await db.delete();
  });

  it('неизвестный профиль отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.start('p9')).rejects.toThrow();
    await expect(service.updateSettings('p9', { focusMinutes: 30 })).rejects.toThrow();
    await db.delete();
  });
});
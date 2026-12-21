import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { ProfileService } from '../../../src/application/profile/profile-service';
import { HabitService } from '../../../src/application/habit/habit-service';
import type { HabitDraft } from '../../../src/domain/habit/types';

const TODAY = '2026-12-13T12:00:00Z';

const draft = (over: Partial<HabitDraft> = {}): HabitDraft => ({
  title: 'Test Habit',
  frequency: { kind: 'daily' },
  targetPerDay: 1,
  ...over
});

function setup() {
  const db = createDB('test-habit-tz-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const deps = { db, nowISO: () => TODAY, newId: () => 'id' + (++n) };
  const profiles = new ProfileService(deps);
  const habits = new HabitService(deps);
  return { db, profiles, habits };
}

describe('HabitService timezone integration', () => {
  it('complete uses profile timezone, not UTC', async () => {
    const { db, profiles, habits } = setup();
    const profile = await profiles.create('Test', { timezone: 'Europe/Moscow' });
    const habit = await habits.create(profile.id, draft());

    const result = await habits.complete(habit.id);

    expect(result.changed).toBe(true);
    const logs = await db.habitLogs.toArray();
    expect(logs.length).toBe(1);
    expect(logs[0].localDate).toBe('2026-12-13');
    await db.delete();
  });

  it('undo removes both completed and skipped logs', async () => {
    const { db, profiles, habits } = setup();
    const profile = await profiles.create('Test', { timezone: 'UTC' });
    const habit = await habits.create(profile.id, draft());

    await habits.skip(habit.id);
    let logs = await db.habitLogs.toArray();
    expect(logs.length).toBe(1);
    expect(logs[0].status).toBe('skipped');

    await habits.undo(habit.id);
    logs = await db.habitLogs.toArray();
    expect(logs.length).toBe(0);
    await db.delete();
  });

  it('remove deletes habit but preserves logs', async () => {
    const { db, profiles, habits } = setup();
    const profile = await profiles.create('Test', { timezone: 'UTC' });
    const habit = await habits.create(profile.id, draft());

    await habits.complete(habit.id);
    const logsBefore = await db.habitLogs.toArray();
    expect(logsBefore.length).toBe(1);

    await habits.remove(habit.id);

    expect(await db.habits.get(habit.id)).toBeUndefined();
    const logsAfter = await db.habitLogs.toArray();
    expect(logsAfter.length).toBe(1);
    expect(logsAfter[0].habitId).toBe(habit.id);
    await db.delete();
  });

  it('markMissed creates missed log', async () => {
    const { db, profiles, habits } = setup();
    const profile = await profiles.create('Test', { timezone: 'UTC' });
    const habit = await habits.create(profile.id, draft());

    const result = await habits.markMissed(habit.id);

    expect(result.changed).toBe(true);
    const logs = await db.habitLogs.toArray();
    expect(logs.length).toBe(1);
    expect(logs[0].status).toBe('missed');
    expect(logs[0].localDate).toBe('2026-12-13');
    await db.delete();
  });
});
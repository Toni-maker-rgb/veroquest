// VQ-004 · Интеграционные тесты: repositories + IndexedDB (fake-indexeddb) — ТЗ §27.
import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { Dexie } from 'dexie';
import { VeroquestDatabase, DB_NAME, SCHEMA_VERSION } from '../../src/infrastructure/database/db';
import { createRepositories, ValidationError } from '../../src/infrastructure/repositories/repositories';
import { withTransaction } from '../../src/infrastructure/database/transaction';
import { createProfile } from '../../src/domain/profile/profile';
import { createTask, completeTask } from '../../src/domain/task/task';
import type { ProgressEvent } from '../../src/domain/progress/types';

let db: VeroquestDatabase;
beforeAll(async () => {
  // Чистая база перед набором тестов
  await Dexie.delete(DB_NAME);
  db = new VeroquestDatabase();
  await db.open();
});

const NOW = '2026-12-12T10:00:00.000Z';

function ev(over: Partial<ProgressEvent> = {}): ProgressEvent {
  return {
    id: over.id ?? 'pe-' + Math.random().toString(36).slice(2),
    profileId: 'p1',
    entityType: 'task',
    entityId: 't1',
    eventType: 'award',
    points: 25,
    occurredAt: NOW,
    idempotencyKey: 'key-' + Math.random().toString(36).slice(2),
    ...over
  };
}

describe('schema', () => {
  it('opens at target schema version with all TZ tables', async () => {
    expect(db.verno).toBe(SCHEMA_VERSION);
    // dexie.tables — числовой объект; имена берём из db.objects (та же база, что и в IndexedDB)
    const names = Object.keys(db.objects);
    for (const t of ['profiles', 'tasks', 'habits', 'habitLogs', 'categories', 'quests', 'goals',
      'progressEvents', 'achievements', 'userAchievements', 'journalEntries', 'media',
      'pomodoroSessions', 'settings', 'licenses', 'syncQueue', 'metadata', 'taskEvents']) {
      expect(names, 'table ' + t).toContain(t);
    }
  });
});

describe('profiles & tasks', () => {
  it('round-trips a valid profile and task', async () => {
    const repos = createRepositories(db);
    const p = createProfile('p1', { name: 'Alice' }, NOW);
    await repos.profiles.put(p);
    const read = await repos.profiles.get('p1');
    expect(read?.name).toBe('Alice');

    const t = createTask('t1', 'p1', { title: 'Run 5k', difficulty: 3, priority: 2 }, NOW);
    await repos.tasks.put(t);
    const got = await repos.tasks.get('t1');
    expect(got?.title).toBe('Run 5k');
    expect(await repos.tasks.byProfile('p1')).toHaveLength(1);
  });

  it('rejects invalid entity before write (strict schema)', async () => {
    const repos = createRepositories(db);
    const bad = { id: 'bad1', profileId: 'p1', title: '', status: 'active' };
    await expect(repos.tasks.put(bad as never)).rejects.toBeInstanceOf(ValidationError);
    expect(await repos.tasks.get('bad1')).toBeUndefined();
  });

  it('rejects unknown fields (strict) and bad enums', async () => {
    const repos = createRepositories(db);
    await expect(repos.tasks.put({
      id: 'bad2', profileId: 'p1', title: 'x', status: 'done', priority: 1, difficulty: 1,
      createdAt: NOW, updatedAt: NOW
    } as never)).rejects.toThrow(/status/);
    await expect(repos.tasks.put({
      id: 'bad3', profileId: 'p1', title: 'x', status: 'active', priority: 1, difficulty: 1,
      createdAt: NOW, updatedAt: NOW, evilField: 1
    } as never)).rejects.toThrow(/evilField/);
  });

  it('quarantines corrupted row on read instead of silently returning garbage', async () => {
    // Пишем битую строку в обход репозитория (имитация повреждения диска)
    await db.tasks.put({ id: 'corrupt1', profileId: 'p1' } as never);
    const repos = createRepositories(db);
    await expect(repos.tasks.get('corrupt1')).rejects.toBeInstanceOf(ValidationError);
    await db.tasks.delete('corrupt1');
  });

  it('profile isolation: byProfile returns only own rows', async () => {
    const repos = createRepositories(db);
    const p2 = createProfile('p2', { name: 'Bob' }, NOW);
    await repos.profiles.put(p2);
    const t2 = createTask('t2', 'p2', { title: 'Bob task' }, NOW);
    await repos.tasks.put(t2);
    const p1Tasks = await repos.tasks.byProfile('p1');
    expect(p1Tasks.map((x) => x.id)).not.toContain('t2');
    const p2Tasks = await repos.tasks.byProfile('p2');
    expect(p2Tasks.map((x) => x.id)).toEqual(['t2']);
    await repos.tasks.delete('t2');
    await repos.profiles.delete('p2');
  });
});

describe('progress events (idempotency, TZ §12)', () => {
  it('addAwardIfNew ignores duplicate idempotencyKey', async () => {
    const repos = createRepositories(db);
    const e = ev({ idempotencyKey: 'dup-1' });
    expect(await repos.progressEvents.addAwardIfNew(e)).toBe(true);
    expect(await repos.progressEvents.addAwardIfNew(ev({ id: 'other-id', idempotencyKey: 'dup-1' }))).toBe(false);
    const all = await repos.progressEvents.byProfile('p1');
    expect(all.filter((x) => x.idempotencyKey === 'dup-1')).toHaveLength(1);
  });

  it('same key in another profile is independent', async () => {
    const repos = createRepositories(db);
    expect(await repos.progressEvents.addAwardIfNew(ev({ profileId: 'pz', idempotencyKey: 'dup-1' }))).toBe(true);
    await repos.progressEvents.bulkPut([]); // noop check
    const pz = await repos.progressEvents.byProfile('pz');
    expect(pz).toHaveLength(1);
  });

  it('page() loads history in slices sorted by occurredAt', async () => {
    const repos = createRepositories(db);
    const many = Array.from({ length: 12 }, (_, i) =>
      ev({ id: 'pg' + i, occurredAt: '2026-12-01T00:0' + String(i).padStart(2, '0') + ':00.000Z', idempotencyKey: 'pg-key-' + i }));
    await repos.progressEvents.bulkPut(many);
    const first = await repos.progressEvents.page('p1', 0, 5);
    expect(first.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < first.length; i++) {
      expect(first[i].occurredAt >= first[i - 1].occurredAt).toBe(true);
    }
  });
});

describe('task completion events (TZ §7)', () => {
  it('double completion cannot store two awards for the same instance', async () => {
    const repos = createRepositories(db);
    const t = createTask('tr1', 'p1', { title: 'Recurring', difficulty: 2 }, NOW);
    const r1 = completeTask(t, [], NOW, 'e1');
    expect(r1.claim).toBeDefined();
    expect(await repos.taskEvents.addIfNew(r1.claim!)).toBe(true);
    // Повторное выполнение того же экземпляра domain-функцией не даёт claim
    const r2 = completeTask(r1.task, [r1.claim!], NOW, 'e2');
    expect(r2.changed).toBe(false);
    // Даже если кто-то попытается записать дубликат напрямую — addIfNew отклонит
    expect(await repos.taskEvents.addIfNew({ ...r1.claim!, id: 'e3' })).toBe(false);
    const events = await repos.taskEvents.byTask('tr1');
    expect(events).toHaveLength(1);
  });
});

describe('transactions (TZ §20)', () => {
  it('rolls back entire group when one write fails; DB survives', async () => {
    const repos = createRepositories(db);
    await expect(withTransaction(['tasks', 'profiles'], async (tx) => {
      await tx.tasks.put(createTask('tx-ok', 'p1', { title: 'ok' }, NOW));
      await tx.tasks.put({ id: 'tx-bad', profileId: 'p1', title: '' } as never); // invalid → throw
    })).rejects.toThrow();
    expect(await repos.tasks.get('tx-ok')).toBeUndefined();
    expect(await repos.tasks.get('tx-bad')).toBeUndefined();
    // База цела: предыдущие данные доступны
    expect(await repos.tasks.get('t1')).toBeDefined();
  });

  it('commits atomically when all writes are valid', async () => {
    await withTransaction(['tasks', 'profiles'], async (tx) => {
      await tx.profiles.put(createProfile('ptx', { name: 'Tx' }, NOW));
      await tx.tasks.put(createTask('ttx', 'ptx', { title: 'tx task' }, NOW));
    });
    const repos = createRepositories(db);
    expect(await repos.tasks.get('ttx')).toBeDefined();
    await repos.tasks.delete('ttx');
    await repos.profiles.delete('ptx');
  });
});

describe('auxiliary stores', () => {
  it('metadata set/get roundtrip', async () => {
    const repos = createRepositories(db);
    await repos.metadata.set('migration.lastVersion', 5, NOW);
    expect(await repos.metadata.get<number>('migration.lastVersion')).toBe(5);
  });

  it('settings rejects non-pbkdf2 pin algorithm (TZ §6 inventory)', async () => {
    const repos = createRepositories(db);
    await expect(repos.settings.put({
      profileId: 'p1', analyticsConsent: false,
      pin: { alg: 'sha' as never, salt: 'abcd1234', hash: 'efgh5678', iterations: 1000 },
      updatedAt: NOW
    })).rejects.toBeInstanceOf(ValidationError);
    await repos.settings.put({ profileId: 'p1', analyticsConsent: true, updatedAt: NOW });
    expect((await repos.settings.get('p1'))?.analyticsConsent).toBe(true);
  });

  it('journal entries indexed by [profileId+localDate]', async () => {
    const repos = createRepositories(db);
    await repos.journalEntries.put({
      id: 'j1', profileId: 'p1', text: 'note', localDate: '2026-12-12',
      createdAt: NOW, updatedAt: NOW, mediaIds: [], links: []
    });
    const day = await repos.journalEntries.onDate('p1', '2026-12-12');
    expect(day.map((d) => d.id)).toEqual(['j1']);
  });

  it('user achievements deduped via [profileId+achievementCode] index', async () => {
    const repos = createRepositories(db);
    expect(await repos.userAchievements.hasUnlocked('p1', 'first_task')).toBe(false);
    await repos.userAchievements.put({ id: 'ua1', profileId: 'p1', achievementCode: 'first_task', unlockedAt: NOW });
    expect(await repos.userAchievements.hasUnlocked('p1', 'first_task')).toBe(true);
  });
});

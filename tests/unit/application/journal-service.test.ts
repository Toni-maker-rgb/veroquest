import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { JournalService } from '../../../src/application/journal/journal-service';
import { createProfile } from '../../../src/domain/profile/profile';
import type { JournalDraft } from '../../../src/domain/journal/types';
import type { Task } from '../../../src/domain/task/types';

const NOW = '2026-12-13T10:00:00.000Z';
const DAY = '2026-12-13';
const PREV = '2026-12-12';

function setup() {
  const db = createDB('test-journal-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new JournalService({ db, nowISO: () => NOW, newId: () => 'id' + (++n) });
  return { db, service };
}

async function seed(db: ReturnType<typeof setup>['db'], id = 'p1') {
  await db.profiles.add(createProfile(id, { name: 'Тест' }, NOW));
}

async function media(db: ReturnType<typeof setup>['db'], id: string, profileId = 'p1') {
  await db.media.add({
    id, profileId, mimeType: 'image/png', size: 1024, createdAt: NOW,
    data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
  });
}

async function task(db: ReturnType<typeof setup>['db'], id: string, profileId = 'p1') {
  const t: Task = {
    id, profileId, title: 'Задача', status: 'active', priority: 2, difficulty: 1,
    createdAt: NOW, updatedAt: NOW
  };
  await db.tasks.add(t);
}

const draft = (over: Partial<JournalDraft> = {}): JournalDraft => ({
  text: 'Текст записи',
  localDate: DAY,
  ...over
});

describe('application/JournalService', () => {
  it('create: сохраняет запись, видно в onDate и range', async () => {
    const { db, service } = setup();
    await seed(db);
    const e = await service.create('p1', draft({ title: 'Заголовок' }));
    expect(e.text).toBe('Текст записи');
    expect((await service.onDate('p1', DAY)).length).toBe(1);
    const r = await service.range('p1', PREV, DAY);
    expect(r.count).toBe(1);
    expect(r.withMedia).toBe(0);
    expect(r.withLinks).toBe(0);
    await db.delete();
  });

  it('create: пустой текст и невалидная дата отклоняются', async () => {
    const { db, service } = setup();
    await seed(db);
    await expect(service.create('p1', draft({ text: '   ' }))).rejects.toThrow();
    await expect(service.create('p1', draft({ localDate: '2026-13-45' }))).rejects.toThrow();
    await expect(service.create('p9', draft())).rejects.toThrow();
    await db.delete();
  });

  it('edit: правка текста, архивная не редактируется', async () => {
    const { db, service } = setup();
    await seed(db);
    const e = await service.create('p1', draft());
    const r = await service.edit(e.id, { text: 'Новый текст' });
    expect(r.changed).toBe(true);
    expect((await service.get(e.id)).text).toBe('Новый текст');
    expect((await service.edit(e.id, { text: 'Новый текст' })).changed).toBe(false);
    await service.archive(e.id);
    const locked = await service.edit(e.id, { text: 'Ещё' });
    expect(locked.changed).toBe(false);
    await db.delete();
  });

  it('archive: скрывает из выборки, повтор no-op', async () => {
    const { db, service } = setup();
    await seed(db);
    const e = await service.create('p1', draft());
    const r = await service.archive(e.id);
    expect(r.changed).toBe(true);
    expect((await service.onDate('p1', DAY)).length).toBe(0);
    expect((await service.archive(e.id)).changed).toBe(false);
    await db.delete();
  });

  it('attachMedia: проверяет существование и владельца', async () => {
    const { db, service } = setup();
    await seed(db);
    await seed(db, 'p2');
    await media(db, 'm1');
    await media(db, 'm9', 'p2');
    const e = await service.create('p1', draft());
    const r = await service.attachMedia(e.id, 'm1');
    expect(r.changed).toBe(true);
    expect(r.entry.mediaIds).toEqual(['m1']);
    expect((await service.attachMedia(e.id, 'm1')).changed).toBe(false);
    await expect(service.attachMedia(e.id, 'nope')).rejects.toThrow();
    await expect(service.attachMedia(e.id, 'm9')).rejects.toThrow();
    await db.delete();
  });

  it('detachMedia: снимает привязку, файл остаётся', async () => {
    const { db, service } = setup();
    await seed(db);
    await media(db, 'm1');
    const e = await service.create('p1', draft({ mediaIds: ['m1'] }));
    const r = await service.detachMedia(e.id, 'm1');
    expect(r.entry.mediaIds).toEqual([]);
    expect(await db.media.count()).toBe(1);
    expect((await service.detachMedia(e.id, 'm1')).changed).toBe(false);
    await db.delete();
  });

  it('create: mediaIds чужого профиля отклоняются', async () => {
    const { db, service } = setup();
    await seed(db);
    await seed(db, 'p2');
    await media(db, 'm9', 'p2');
    await expect(service.create('p1', draft({ mediaIds: ['m9'] }))).rejects.toThrow();
    expect(await db.journalEntries.count()).toBe(0);
    await db.delete();
  });

  it('addLink: проверяет существование задачи и владельца', async () => {
    const { db, service } = setup();
    await seed(db);
    await seed(db, 'p2');
    await task(db, 't1');
    await task(db, 't9', 'p2');
    const e = await service.create('p1', draft());
    const r = await service.addLink(e.id, { entityType: 'task', entityId: 't1' });
    expect(r.changed).toBe(true);
    expect(r.entry.links.length).toBe(1);
    expect((await service.addLink(e.id, { entityType: 'task', entityId: 't1' })).changed).toBe(false);
    await expect(service.addLink(e.id, { entityType: 'task', entityId: 'nope' })).rejects.toThrow();
    await expect(service.addLink(e.id, { entityType: 'task', entityId: 't9' })).rejects.toThrow();
    await db.delete();
  });

  it('removeLink и linkedEntries', async () => {
    const { db, service } = setup();
    await seed(db);
    await task(db, 't1');
    const a = await service.create('p1', draft({ links: [{ entityType: 'task', entityId: 't1' }] }));
    await service.create('p1', draft({ text: 'Без связи' }));
    const linked = await service.linkedEntries('p1', { entityType: 'task', entityId: 't1' });
    expect(linked.length).toBe(1);
    expect(linked[0].id).toBe(a.id);
    const r = await service.removeLink(a.id, { entityType: 'task', entityId: 't1' });
    expect(r.entry.links).toEqual([]);
    expect((await service.linkedEntries('p1', { entityType: 'task', entityId: 't1' })).length).toBe(0);
    await db.delete();
  });

  it('search: по тексту и заголовку, без архивных', async () => {
    const { db, service } = setup();
    await seed(db);
    await service.create('p1', draft({ text: 'Утренняя пробежка' }));
    await service.create('p1', draft({ text: 'Вечерний чай', title: 'ПРОБЕЖКА план' }));
    const arch = await service.create('p1', draft({ text: 'пробежка архив' }));
    await service.archive(arch.id);
    expect((await service.search('p1', 'пробежка')).length).toBe(2);
    expect((await service.search('p1', 'ЧАЙ')).length).toBe(1);
    expect((await service.search('p1', '   ')).length).toBe(0);
    expect((await service.search('p1', 'нет такого')).length).toBe(0);
    await db.delete();
  });

  it('range: границы валидируются, счётчики корректны', async () => {
    const { db, service } = setup();
    await seed(db);
    await media(db, 'm1');
    await task(db, 't1');
    await service.create('p1', draft({ mediaIds: ['m1'], links: [{ entityType: 'task', entityId: 't1' }] }));
    await service.create('p1', draft({ text: 'Простая', localDate: PREV }));
    const r = await service.range('p1', PREV, DAY);
    expect(r.count).toBe(2);
    expect(r.withMedia).toBe(1);
    expect(r.withLinks).toBe(1);
    await expect(service.range('p1', DAY, PREV)).rejects.toThrow();
    await expect(service.range('p1', 'bad', DAY)).rejects.toThrow();
    await db.delete();
  });

  it('remove: возвращает осиротевшие media, общие не трогает', async () => {
    const { db, service } = setup();
    await seed(db);
    await media(db, 'm1');
    await media(db, 'm2');
    const a = await service.create('p1', draft({ mediaIds: ['m1', 'm2'] }));
    await service.create('p1', draft({ text: 'Вторая', mediaIds: ['m2'] }));
    const r = await service.remove(a.id);
    expect(r.removed).toBe(true);
    expect(r.orphanedMediaIds).toEqual(['m1']);
    expect(await db.journalEntries.count()).toBe(1);
    expect(await db.media.count()).toBe(2);
    await db.delete();
  });

  it('изоляция: чужие записи не попадают в выборки', async () => {
    const { db, service } = setup();
    await seed(db);
    await seed(db, 'p2');
    await service.create('p1', draft());
    await service.create('p2', draft({ text: 'Чужая' }));
    expect((await service.onDate('p1', DAY)).length).toBe(1);
    expect((await service.range('p1', PREV, DAY)).count).toBe(1);
    expect((await service.search('p1', 'Чужая')).length).toBe(0);
    await db.delete();
  });

  it('неизвестная запись отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.get('e9')).rejects.toThrow();
    await expect(service.edit('e9', { text: 'x' })).rejects.toThrow();
    await expect(service.archive('e9')).rejects.toThrow();
    await db.delete();
  });
});
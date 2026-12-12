import { describe, expect, it } from 'vitest';
import {
  addLink, archiveEntry, attachMedia, createEntry, detachMedia, editEntry,
  entriesBetween, entriesOnDate, MAX_MEDIA_BYTES, MAX_MEDIA_PER_ENTRY, mediaTotals,
  removeLink, safeFileName, sniffImageMime, validateMediaUpload
} from '../../../src/domain/journal/journal';
import type { JournalEntry, MediaMeta } from '../../../src/domain/journal/types';

const NOW = '2026-12-10T08:00:00.000Z';
const LATER = '2026-12-11T08:00:00.000Z';
const mk = (over: Partial<JournalEntry> = {}): JournalEntry => ({
  ...createEntry('j1', 'p1', { text: 'Заметка', localDate: '2026-12-10' }, NOW), ...over
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const SVG = new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x20, 0x78, 0x6d, 0x6c, 0x6e, 0x73, 0x3d, 0x22]);

describe('domain/journal', () => {
  it('создание: валидация текста, даты, длины заголовка', () => {
    expect(() => createEntry('j', 'p', { text: '   ', localDate: '2026-12-10' }, NOW)).toThrow();
    expect(() => createEntry('j', 'p', { text: 'x'.repeat(20001), localDate: '2026-12-10' }, NOW)).toThrow();
    expect(() => createEntry('j', 'p', { text: 'x', localDate: '2026-13-40' }, NOW)).toThrow();
    expect(() => createEntry('j', 'p', { text: 'x', localDate: '2026-12-10', title: 't'.repeat(121) }, NOW)).toThrow();
    const e = createEntry('j', 'p', { text: ' Текст ', localDate: '2026-12-10', title: '  ' }, NOW);
    expect(e.text).toBe('Текст');
    expect(e.title).toBeUndefined();
    expect(e.mediaIds).toEqual([]);
  });

  it('дубли медиа и связей при создании схлопываются, лимит вложений соблюдается', () => {
    const ids = Array.from({ length: 14 }, (_, i) => 'm' + i);
    const e = createEntry('j', 'p', {
      text: 'x', localDate: '2026-12-10', mediaIds: [...ids, 'm0'],
      links: [{ entityType: 'goal', entityId: 'g1' }, { entityType: 'goal', entityId: 'g1' }]
    }, NOW);
    expect(e.mediaIds.length).toBe(MAX_MEDIA_PER_ENTRY);
    expect(e.links.length).toBe(1);
  });

  it('правка: changed, no-op, архив закрыт, дата валидируется', () => {
    const e = mk();
    const ed = editEntry(e, { text: 'Новый' }, LATER);
    expect(ed.changed).toBe(true);
    expect(ed.entry.updatedAt).toBe(LATER);
    expect(editEntry(ed.entry, { text: 'Новый' }, LATER).changed).toBe(false);
    expect(() => editEntry(e, { localDate: 'плохая' }, LATER)).toThrow();
    expect(editEntry(archiveEntry(e, LATER).entry, { text: 'Взлом' }, LATER).changed).toBe(false);
  });

  it('attach идемпотентен и ограничен, detach сохраняет запись', () => {
    let e = mk();
    e = attachMedia(e, 'm1', LATER).entry;
    expect(attachMedia(e, 'm1', LATER).changed).toBe(false);
    const full = mk({ mediaIds: Array.from({ length: MAX_MEDIA_PER_ENTRY }, (_, i) => 'x' + i) });
    expect(attachMedia(full, 'overflow', LATER).changed).toBe(false);
    const d = detachMedia(e, 'm1', LATER);
    expect(d.changed).toBe(true);
    expect(d.entry.mediaIds).toEqual([]);
    expect(d.entry.text).toBe('Заметка');
    expect(detachMedia(d.entry, 'm1', LATER).changed).toBe(false);
  });

  it('связи с целью/задачей/квестом: add/remove идемпотентны', () => {
    let e = mk();
    e = addLink(e, { entityType: 'goal', entityId: 'g1' }, LATER).entry;
    expect(addLink(e, { entityType: 'goal', entityId: 'g1' }, LATER).changed).toBe(false);
    e = addLink(e, { entityType: 'task', entityId: 't1' }, LATER).entry;
    expect(e.links.length).toBe(2);
    const r = removeLink(e, { entityType: 'goal', entityId: 'g1' }, LATER);
    expect(r.entry.links.map((l) => l.entityId)).toEqual(['t1']);
    expect(removeLink(r.entry, { entityType: 'goal', entityId: 'g1' }, LATER).changed).toBe(false);
  });

  it('выборка по профилю и диапазону дат, архив исключён', () => {
    const a = mk({ id: 'a', localDate: '2026-12-09' });
    const b = mk({ id: 'b', localDate: '2026-12-10' });
    const other = mk({ id: 'c', profileId: 'p2' });
    const arch = archiveEntry(mk({ id: 'd' }), LATER).entry;
    const list = entriesBetween([a, b, other, arch], 'p1', '2026-12-01', '2026-12-31');
    expect(list.map((e) => e.id)).toEqual(['b', 'a']);
    expect(entriesOnDate([a, b], 'p1', '2026-12-09').map((e) => e.id)).toEqual(['a']);
  });

  it('архив — soft delete: mediaIds сохранены как история', () => {
    const e = attachMedia(mk(), 'm1', NOW).entry;
    const a = archiveEntry(e, LATER);
    expect(a.entry.mediaIds).toEqual(['m1']);
    expect(a.entry.archivedAt).toBe(LATER);
    expect(archiveEntry(a.entry, LATER).changed).toBe(false);
    expect(attachMedia(a.entry, 'm2', LATER).changed).toBe(false);
  });

  it('сниффинг фактического типа по магическим байтам', () => {
    expect(sniffImageMime(PNG)).toBe('image/png');
    expect(sniffImageMime(JPG)).toBe('image/jpeg');
    expect(sniffImageMime(GIF)).toBe('image/gif');
    expect(sniffImageMime(WEBP)).toBe('image/webp');
    expect(sniffImageMime(SVG)).toBeNull();
    expect(sniffImageMime(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it('загрузка: заявленный MIME обязан совпасть с фактическим', () => {
    const ok = validateMediaUpload({ declaredMime: 'image/png', size: 1024, bytes: PNG }, { count: 0, bytes: 0 });
    expect(ok).toEqual({ ok: true, mime: 'image/png' });
    const lie = validateMediaUpload({ declaredMime: 'image/png', size: 1024, bytes: JPG }, { count: 0, bytes: 0 });
    expect(lie).toEqual({ ok: false, reason: 'mime-mismatch' });
  });

  it('загрузка: SVG/HTML запрещены, размер и квоты ограничены', () => {
    expect(validateMediaUpload({ declaredMime: 'image/svg+xml', size: 100, bytes: SVG }, { count: 0, bytes: 0 }))
      .toEqual({ ok: false, reason: 'mime-not-allowed' });
    expect(validateMediaUpload({ declaredMime: 'text/html', size: 100, bytes: SVG }, { count: 0, bytes: 0 }))
      .toEqual({ ok: false, reason: 'mime-not-allowed' });
    expect(validateMediaUpload({ declaredMime: 'image/png', size: MAX_MEDIA_BYTES + 1, bytes: PNG }, { count: 0, bytes: 0 }))
      .toEqual({ ok: false, reason: 'too-large' });
    expect(validateMediaUpload({ declaredMime: 'image/png', size: 0, bytes: PNG }, { count: 0, bytes: 0 }))
      .toEqual({ ok: false, reason: 'empty' });
    expect(validateMediaUpload({ declaredMime: 'image/png', size: 1024, bytes: PNG }, { count: 2000, bytes: 0 }))
      .toEqual({ ok: false, reason: 'quota' });
  });

  it('имя файла не источник доверия: путь и управляющие символы срезаются', () => {
    expect(safeFileName('C:\\temp\\evil.png')).toBe('evil.png');
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('a\u0000b\u001fc.png')).toBe('abc.png');
    expect(safeFileName('   ')).toBe('file');
    expect(safeFileName('x'.repeat(200)).length).toBe(80);
  });

  it('итоги медиа и детерминизм создания', () => {
    const items: MediaMeta[] = [
      { id: 'm1', profileId: 'p1', mimeType: 'image/png', size: 100, createdAt: NOW },
      { id: 'm2', profileId: 'p1', mimeType: 'image/jpeg', size: 250, createdAt: NOW }
    ];
    expect(mediaTotals(items)).toEqual({ count: 2, bytes: 350 });
    const d = { text: 'x', localDate: '2026-12-10' };
    expect(createEntry('j', 'p', d, NOW)).toEqual(createEntry('j', 'p', d, NOW));
  });
});

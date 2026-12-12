import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/journal/types.ts': `export type ImageMime = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
export type EntryLinkType = 'goal' | 'task' | 'quest';

export interface EntryLink { entityType: EntryLinkType; entityId: string }

export interface JournalEntry {
  id: string;
  profileId: string;
  title?: string;
  text: string;
  localDate: string;
  createdAt: string;
  updatedAt: string;
  mediaIds: string[];
  links: EntryLink[];
  archivedAt?: string;
}

export interface JournalDraft {
  title?: string;
  text: string;
  localDate: string;
  mediaIds?: string[];
  links?: EntryLink[];
}

export interface JournalPatch { title?: string; text?: string; localDate?: string }

export interface MediaMeta {
  id: string;
  profileId: string;
  mimeType: ImageMime;
  size: number;
  createdAt: string;
  fileName?: string;
}

export interface MediaTotals { count: number; bytes: number }

export type MediaRejection = 'empty' | 'too-large' | 'mime-not-allowed' | 'mime-mismatch' | 'quota';

export interface MediaUploadInput { declaredMime: string; size: number; bytes: Uint8Array }
`,
  'src/domain/journal/journal.ts': `import type {
  EntryLink, ImageMime, JournalDraft, JournalEntry, JournalPatch, MediaMeta,
  MediaRejection, MediaTotals, MediaUploadInput
} from './types';
import { isLocalDate } from '../../shared/utils/date';

export const MAX_TEXT = 20000;
export const MAX_TITLE = 120;
export const MAX_MEDIA_PER_ENTRY = 10;
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
export const MAX_MEDIA_COUNT = 2000;
export const MAX_TOTAL_BYTES = 200 * 1024 * 1024;

export const ALLOWED_MIME: ImageMime[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

function cleanText(text: string): string {
  const t = text.trim();
  if (!t) throw new Error('Entry text is required');
  if (t.length > MAX_TEXT) throw new Error('Entry text too long');
  return t;
}

function cleanTitle(title?: string): string | undefined {
  if (title === undefined) return undefined;
  const t = title.trim();
  if (t.length > MAX_TITLE) throw new Error('Entry title too long');
  return t || undefined;
}

function cleanLinks(links: EntryLink[] | undefined): EntryLink[] {
  const out: EntryLink[] = [];
  const seen = new Set<string>();
  for (const l of links ?? []) {
    const key = l.entityType + ':' + l.entityId;
    if (!l.entityId || seen.has(key)) continue;
    seen.add(key);
    out.push({ entityType: l.entityType, entityId: l.entityId });
  }
  return out;
}

export function createEntry(id: string, profileId: string, draft: JournalDraft, nowISO: string): JournalEntry {
  if (!isLocalDate(draft.localDate)) throw new Error('Invalid localDate');
  const mediaIds = [...new Set(draft.mediaIds ?? [])].slice(0, MAX_MEDIA_PER_ENTRY);
  return {
    id, profileId,
    title: cleanTitle(draft.title),
    text: cleanText(draft.text),
    localDate: draft.localDate,
    createdAt: nowISO,
    updatedAt: nowISO,
    mediaIds,
    links: cleanLinks(draft.links)
  };
}

export function editEntry(entry: JournalEntry, patch: JournalPatch, nowISO: string): { entry: JournalEntry; changed: boolean } {
  if (entry.archivedAt) return { entry, changed: false };
  const text = patch.text !== undefined ? cleanText(patch.text) : entry.text;
  const title = patch.title !== undefined ? cleanTitle(patch.title) : entry.title;
  const localDate = patch.localDate !== undefined ? patch.localDate : entry.localDate;
  if (patch.localDate !== undefined && !isLocalDate(localDate)) throw new Error('Invalid localDate');
  if (text === entry.text && title === entry.title && localDate === entry.localDate) return { entry, changed: false };
  return { entry: { ...entry, text, title, localDate, updatedAt: nowISO }, changed: true };
}

export function archiveEntry(entry: JournalEntry, nowISO: string): { entry: JournalEntry; changed: boolean } {
  if (entry.archivedAt) return { entry, changed: false };
  return { entry: { ...entry, archivedAt: nowISO, updatedAt: nowISO }, changed: true };
}

export function attachMedia(entry: JournalEntry, mediaId: string, nowISO: string): { entry: JournalEntry; changed: boolean } {
  if (entry.archivedAt || !mediaId) return { entry, changed: false };
  if (entry.mediaIds.includes(mediaId)) return { entry, changed: false };
  if (entry.mediaIds.length >= MAX_MEDIA_PER_ENTRY) return { entry, changed: false };
  return { entry: { ...entry, mediaIds: [...entry.mediaIds, mediaId], updatedAt: nowISO }, changed: true };
}

export function detachMedia(entry: JournalEntry, mediaId: string, nowISO: string): { entry: JournalEntry; changed: boolean } {
  if (!entry.mediaIds.includes(mediaId)) return { entry, changed: false };
  return { entry: { ...entry, mediaIds: entry.mediaIds.filter((m) => m !== mediaId), updatedAt: nowISO }, changed: true };
}

export function addLink(entry: JournalEntry, link: EntryLink, nowISO: string): { entry: JournalEntry; changed: boolean } {
  if (entry.archivedAt || !link.entityId) return { entry, changed: false };
  if (entry.links.some((l) => l.entityType === link.entityType && l.entityId === link.entityId)) return { entry, changed: false };
  return { entry: { ...entry, links: [...entry.links, { ...link }], updatedAt: nowISO }, changed: true };
}

export function removeLink(entry: JournalEntry, link: EntryLink, nowISO: string): { entry: JournalEntry; changed: boolean } {
  const next = entry.links.filter((l) => !(l.entityType === link.entityType && l.entityId === link.entityId));
  if (next.length === entry.links.length) return { entry, changed: false };
  return { entry: { ...entry, links: next, updatedAt: nowISO }, changed: true };
}

export function entriesBetween(entries: JournalEntry[], profileId: string, from: string, to: string): JournalEntry[] {
  return entries
    .filter((e) => e.profileId === profileId && !e.archivedAt && e.localDate >= from && e.localDate <= to)
    .sort((a, b) => (a.localDate === b.localDate ? (a.createdAt < b.createdAt ? 1 : -1) : a.localDate < b.localDate ? 1 : -1));
}

export function entriesOnDate(entries: JournalEntry[], profileId: string, localDate: string): JournalEntry[] {
  return entriesBetween(entries, profileId, localDate, localDate);
}

export function mediaTotals(items: MediaMeta[]): MediaTotals {
  return { count: items.length, bytes: items.reduce((a, m) => a + m.size, 0) };
}

export function sniffImageMime(bytes: Uint8Array): ImageMime | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
      (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return 'image/gif';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

export function validateMediaUpload(
  input: MediaUploadInput, totals: MediaTotals
): { ok: true; mime: ImageMime } | { ok: false; reason: MediaRejection } {
  if (!Number.isInteger(input.size) || input.size <= 0) return { ok: false, reason: 'empty' };
  if (input.size > MAX_MEDIA_BYTES) return { ok: false, reason: 'too-large' };
  if (!ALLOWED_MIME.includes(input.declaredMime as ImageMime)) return { ok: false, reason: 'mime-not-allowed' };
  const actual = sniffImageMime(input.bytes);
  if (actual === null || actual !== input.declaredMime) return { ok: false, reason: 'mime-mismatch' };
  if (totals.count >= MAX_MEDIA_COUNT || totals.bytes + input.size > MAX_TOTAL_BYTES) return { ok: false, reason: 'quota' };
  return { ok: true, mime: actual };
}

export function safeFileName(raw: string): string {
  const base = raw.split('\\\\').join('/').split('/').pop() ?? '';
  const cleaned = Array.from(base)
    .filter((ch) => { const c = ch.codePointAt(0) ?? 0; return c >= 32 && c !== 127; })
    .join('')
    .trim()
    .slice(0, 80);
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'file';
  return cleaned;
}
`,
  'tests/unit/domain/journal.test.ts': `import { describe, expect, it } from 'vitest';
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
    expect(safeFileName('C:\\\\temp\\\\evil.png')).toBe('evil.png');
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('a\\u0000b\\u001fc.png')).toBe('abc.png');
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
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/journal создан: 3 файла.');
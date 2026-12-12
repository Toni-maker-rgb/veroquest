import type {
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
  const base = raw.split('\\').join('/').split('/').pop() ?? '';
  const cleaned = Array.from(base)
    .filter((ch) => { const c = ch.codePointAt(0) ?? 0; return c >= 32 && c !== 127; })
    .join('')
    .trim()
    .slice(0, 80);
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'file';
  return cleaned;
}

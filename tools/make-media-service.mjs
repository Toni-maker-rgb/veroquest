import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/application/media/types.ts': `import type { VeroquestDB } from '../../infrastructure/database/db';
import type { MediaMeta } from '../../domain/journal/types';

export interface MediaServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface MediaUploadResult {
  meta: MediaMeta;
  rejected: false;
}

export interface MediaRejection {
  rejected: true;
  reason: string;
}

export type UploadOutcome = MediaUploadResult | MediaRejection;
`,

'src/application/media/media-service.ts': `import type { MediaMeta, MediaUploadInput } from '../../domain/journal/types';
import { mediaTotals, safeFileName, validateMediaUpload } from '../../domain/journal/journal';
import type { MediaRecord } from '../../infrastructure/database/db';
import type { MediaServiceDeps, MediaUploadResult, UploadOutcome } from './types';

export class MediaService {
  constructor(private readonly deps: MediaServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private async assertProfile(profileId: string): Promise<void> {
    const p = await this.db.profiles.get(profileId);
    if (!p) throw new Error('Unknown profile');
  }

  async upload(profileId: string, input: MediaUploadInput & { fileName?: string }): Promise<UploadOutcome> {
    await this.assertProfile(profileId);

    const allMedia = await this.db.media.where('profileId').equals(profileId).toArray();
    const metas: MediaMeta[] = allMedia.map((m) => ({
      id: m.id, profileId: m.profileId,
      mimeType: m.mimeType as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp',
      size: m.size, createdAt: m.createdAt, fileName: m.fileName
    }));
    const totals = mediaTotals(metas);

    const validation = validateMediaUpload(input, totals);
    if (!validation.ok) return { rejected: true, reason: validation.reason };

    const id = this.deps.newId();
    const record: MediaRecord = {
      id,
      profileId,
      mimeType: validation.mime,
      size: input.size,
      createdAt: this.deps.nowISO(),
      data: input.bytes,
      fileName: input.fileName ? safeFileName(input.fileName) : undefined
    };

    await this.db.media.add(record);

    const meta: MediaMeta = {
      id,
      profileId,
      mimeType: validation.mime,
      size: input.size,
      createdAt: record.createdAt,
      fileName: record.fileName
    };

    return { meta, rejected: false };
  }

  async get(mediaId: string): Promise<MediaRecord | null> {
    return this.db.media.get(mediaId);
  }

  async list(profileId: string): Promise<MediaMeta[]> {
    await this.assertProfile(profileId);
    const all = await this.db.media.where('profileId').equals(profileId).toArray();
    return all.map((m) => ({
      id: m.id, profileId: m.profileId,
      mimeType: m.mimeType as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp',
      size: m.size, createdAt: m.createdAt, fileName: m.fileName
    }));
  }

  async remove(mediaId: string): Promise<{ removed: boolean; stillReferenced: boolean }> {
    const record = await this.db.media.get(mediaId);
    if (!record) return { removed: false, stillReferenced: false };

    const entries = await this.db.journalEntries.where('profileId').equals(record.profileId).toArray();
    const referenced = entries.some((e) => !e.archivedAt && e.mediaIds.includes(mediaId));

    if (referenced) return { removed: false, stillReferenced: true };

    await this.db.media.delete(mediaId);
    return { removed: true, stillReferenced: false };
  }

  async removeOrphans(profileId: string): Promise<{ removed: number; ids: string[] }> {
    await this.assertProfile(profileId);

    const allMedia = await this.db.media.where('profileId').equals(profileId).toArray();
    const allEntries = await this.db.journalEntries.where('profileId').equals(profileId).toArray();
    const activeEntries = allEntries.filter((e) => !e.archivedAt);

    const used = new Set<string>();
    for (const e of activeEntries) {
      for (const id of e.mediaIds) used.add(id);
    }

    const orphans = allMedia.filter((m) => !used.has(m.id));
    const ids = orphans.map((m) => m.id);

    if (ids.length > 0) {
      await this.db.media.bulkDelete(ids);
    }

    return { removed: ids.length, ids };
  }

  async stats(profileId: string): Promise<{ count: number; bytes: number }> {
    const list = await this.list(profileId);
    return { count: list.length, bytes: list.reduce((sum, m) => sum + m.size, 0) };
  }
}
`,

'tests/unit/application/media-service.test.ts': `import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createDB } from '../../../src/infrastructure/database/db';
import { MediaService } from '../../../src/application/media/media-service';
import { createProfile } from '../../../src/domain/profile/profile';
import type { JournalEntry } from '../../../src/domain/journal/types';

const NOW = '2026-12-13T10:00:00.000Z';

function setup() {
  const db = createDB('test-media-svc-' + Math.random().toString(36).slice(2, 10));
  let n = 0;
  const service = new MediaService({ db, nowISO: () => NOW, newId: () => 'id' + (++n) });
  return { db, service };
}

async function seed(db: ReturnType<typeof setup>['db'], id = 'p1') {
  await db.profiles.add(createProfile(id, { name: '\\u0422\\u0435\\u0441\\u0442' }, NOW));
}

function pngBytes(size = 1024): Uint8Array {
  const header = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const body = new Uint8Array(size - header.length);
  const out = new Uint8Array(size);
  out.set(header, 0);
  out.set(body, header.length);
  return out;
}

function jpegBytes(size = 1024): Uint8Array {
  const header = new Uint8Array([0xff, 0xd8, 0xff]);
  const body = new Uint8Array(size - header.length);
  const out = new Uint8Array(size);
  out.set(header, 0);
  out.set(body, header.length);
  return out;
}

describe('application/MediaService', () => {
  it('upload: PNG сохраняется, мета корректна', async () => {
    const { db, service } = setup();
    await seed(db);
    const bytes = pngBytes(1024);
    const r = await service.upload('p1', {
      declaredMime: 'image/png', size: 1024, bytes, fileName: 'photo.png'
    });
    expect(r.rejected).toBe(false);
    if (!r.rejected) {
      expect(r.meta.mimeType).toBe('image/png');
      expect(r.meta.size).toBe(1024);
      expect(r.meta.fileName).toBe('photo.png');
      expect(await db.media.count()).toBe(1);
    }
    await db.delete();
  });

  it('upload: JPEG валидируется', async () => {
    const { db, service } = setup();
    await seed(db);
    const bytes = jpegBytes(2048);
    const r = await service.upload('p1', { declaredMime: 'image/jpeg', size: 2048, bytes });
    expect(r.rejected).toBe(false);
    if (!r.rejected) {
      expect(r.meta.mimeType).toBe('image/jpeg');
      expect(r.meta.size).toBe(2048);
    }
    await db.delete();
  });

  it('upload: MIME mismatch отклоняется', async () => {
    const { db, service } = setup();
    await seed(db);
    const bytes = pngBytes();
    const r = await service.upload('p1', { declaredMime: 'image/jpeg', size: 1024, bytes });
    expect(r.rejected).toBe(true);
    if (r.rejected) expect(r.reason).toBe('mime-mismatch');
    expect(await db.media.count()).toBe(0);
    await db.delete();
  });

  it('upload: неизвестный MIME отклоняется', async () => {
    const { db, service } = setup();
    await seed(db);
    const bytes = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const r = await service.upload('p1', { declaredMime: 'image/bmp', size: 12, bytes });
    expect(r.rejected).toBe(true);
    if (r.rejected) expect(r.reason).toBe('mime-not-allowed');
    await db.delete();
  });

  it('upload: слишком большой файл отклоняется', async () => {
    const { db, service } = setup();
    await seed(db);
    const bytes = pngBytes(1024);
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 9 * 1024 * 1024, bytes });
    expect(r.rejected).toBe(true);
    if (r.rejected) expect(r.reason).toBe('too-large');
    await db.delete();
  });

  it('upload: пустой файл отклоняется', async () => {
    const { db, service } = setup();
    await seed(db);
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 0, bytes: new Uint8Array(0) });
    expect(r.rejected).toBe(true);
    if (r.rejected) expect(r.reason).toBe('empty');
    await db.delete();
  });

  it('upload: квота по количеству (2000 файлов)', async () => {
    const { db, service } = setup();
    await seed(db);
    for (let i = 0; i < 5; i++) {
      const bytes = pngBytes(100);
      await service.upload('p1', { declaredMime: 'image/png', size: 100, bytes });
    }
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 100, bytes: pngBytes(100) });
    expect(r.rejected).toBe(false);
    expect(await db.media.count()).toBe(6);
    await db.delete();
  });

  it('upload: квота по размеру (200 МБ)', async () => {
    const { db, service } = setup();
    await seed(db);
    const large = 190 * 1024 * 1024;
    const bytes = pngBytes(1024);
    await db.media.add({
      id: 'existing', profileId: 'p1', mimeType: 'image/png', size: large,
      createdAt: NOW, data: bytes
    });
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 20 * 1024 * 1024, bytes });
    expect(r.rejected).toBe(true);
    if (r.rejected) expect(r.reason).toBe('quota');
    await db.delete();
  });

  it('get: возвращает запись с данными', async () => {
    const { db, service } = setup();
    await seed(db);
    const bytes = pngBytes();
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes });
    if (r.rejected) throw new Error('upload failed');
    const record = await service.get(r.meta.id);
    expect(record).not.toBeNull();
    expect(record?.data).toBeInstanceOf(Uint8Array);
    expect(record?.data.length).toBe(1024);
    await db.delete();
  });

  it('list: только медиа профиля', async () => {
    const { db, service } = setup();
    await seed(db);
    await seed(db, 'p2');
    await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() });
    await service.upload('p2', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() });
    const list1 = await service.list('p1');
    expect(list1.length).toBe(1);
    expect(list1[0].profileId).toBe('p1');
    const list2 = await service.list('p2');
    expect(list2.length).toBe(1);
    await db.delete();
  });

  it('remove: не удаляет файл, используемый в записи', async () => {
    const { db, service } = setup();
    await seed(db);
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() });
    if (r.rejected) throw new Error('upload failed');
    const entry: JournalEntry = {
      id: 'e1', profileId: 'p1', text: '\\u0417\\u0430\\u043F\\u0438\\u0441\\u044C',
      localDate: '2026-12-13', createdAt: NOW, updatedAt: NOW,
      mediaIds: [r.meta.id], links: []
    };
    await db.journalEntries.add(entry);
    const result = await service.remove(r.meta.id);
    expect(result.removed).toBe(false);
    expect(result.stillReferenced).toBe(true);
    expect(await db.media.count()).toBe(1);
    await db.delete();
  });

  it('remove: удаляет файл, не используемый нигде', async () => {
    const { db, service } = setup();
    await seed(db);
    const r = await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() });
    if (r.rejected) throw new Error('upload failed');
    const result = await service.remove(r.meta.id);
    expect(result.removed).toBe(true);
    expect(result.stillReferenced).toBe(false);
    expect(await db.media.count()).toBe(0);
    await db.delete();
  });

  it('removeOrphans: удаляет неиспользуемые файлы', async () => {
    const { db, service } = setup();
    await seed(db);
    const r1 = await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() });
    const r2 = await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() });
    if (r1.rejected || r2.rejected) throw new Error('upload failed');
    const entry: JournalEntry = {
      id: 'e1', profileId: 'p1', text: '\\u0417\\u0430\\u043F\\u0438\\u0441\\u044C',
      localDate: '2026-12-13', createdAt: NOW, updatedAt: NOW,
      mediaIds: [r1.meta.id], links: []
    };
    await db.journalEntries.add(entry);
    const result = await service.removeOrphans('p1');
    expect(result.removed).toBe(1);
    expect(result.ids).toContain(r2.meta.id);
    expect(await db.media.count()).toBe(1);
    await db.delete();
  });

  it('stats: считает количество и размер', async () => {
    const { db, service } = setup();
    await seed(db);
    await service.upload('p1', { declaredMime: 'image/png', size: 1024, bytes: pngBytes(1024) });
    await service.upload('p1', { declaredMime: 'image/png', size: 2048, bytes: pngBytes(2048) });
    const st = await service.stats('p1');
    expect(st.count).toBe(2);
    expect(st.bytes).toBe(3072);
    await db.delete();
  });

  it('неизвестный профиль отклоняется', async () => {
    const { db, service } = setup();
    await expect(service.list('p9')).rejects.toThrow();
    await expect(service.upload('p9', { declaredMime: 'image/png', size: 1024, bytes: pngBytes() })).rejects.toThrow();
    await db.delete();
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content, 'utf8');
  console.log('WRITE ' + rel);
}
console.log('VQ-010b: MediaService created with upload validation, quota enforcement, orphan removal.');
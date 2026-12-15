import type { MediaMeta, MediaUploadInput } from '../../domain/journal/types';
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
    const record = await this.db.media.get(mediaId);
    return record ?? null;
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

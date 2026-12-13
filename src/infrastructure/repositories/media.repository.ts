import type { MediaRecord } from '../database/db';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class MediaRepository extends BaseRepository<MediaRecord> {
  constructor(db: VeroquestDB) {
    super(db.media);
  }

  async getByProfileId(profileId: string): Promise<MediaRecord[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }
}
import type { SettingsRecord } from '../database/db';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class SettingsRepository extends BaseRepository<SettingsRecord> {
  constructor(db: VeroquestDB) {
    super(db.settings);
  }

  async getByProfileId(profileId: string): Promise<SettingsRecord[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByProfileIdAndKey(profileId: string, key: string): Promise<SettingsRecord | undefined> {
    return this.table
      .where('[profileId+key]')
      .equals([profileId, key])
      .first();
  }
}
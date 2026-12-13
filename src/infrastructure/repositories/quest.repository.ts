import type { Quest } from '../../domain/quest/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class QuestRepository extends BaseRepository<Quest> {
  constructor(db: VeroquestDB) {
    super(db.quests);
  }

  async getByProfileId(profileId: string): Promise<Quest[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByProfileIdAndStatus(profileId: string, status: string): Promise<Quest[]> {
    return this.table
      .where('profileId')
      .equals(profileId)
      .and((q) => q.status === status)
      .toArray();
  }
}
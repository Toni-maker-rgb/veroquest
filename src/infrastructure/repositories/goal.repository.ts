import type { Goal } from '../../domain/goal/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class GoalRepository extends BaseRepository<Goal> {
  constructor(db: VeroquestDB) {
    super(db.goals);
  }

  async getByProfileId(profileId: string): Promise<Goal[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByProfileIdAndStatus(profileId: string, status: string): Promise<Goal[]> {
    return this.table
      .where('profileId')
      .equals(profileId)
      .and((g) => g.status === status)
      .toArray();
  }
}
import type { ProgressEvent } from '../../domain/progress/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class ProgressEventRepository extends BaseRepository<ProgressEvent> {
  constructor(db: VeroquestDB) {
    super(db.progressEvents);
  }

  async getByProfileId(profileId: string): Promise<ProgressEvent[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByIdempotencyKey(key: string): Promise<ProgressEvent | undefined> {
    return this.table.where('idempotencyKey').equals(key).first();
  }
}
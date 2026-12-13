import type { Task } from '../../domain/task/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class TaskRepository extends BaseRepository<Task> {
  constructor(db: VeroquestDB) {
    super(db.tasks);
  }

  async getByProfileId(profileId: string): Promise<Task[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByProfileIdAndStatus(profileId: string, status: string): Promise<Task[]> {
    return this.table
      .where('profileId')
      .equals(profileId)
      .and((t) => t.status === status)
      .toArray();
  }
}
import type { PomodoroSessionRecord } from '../database/db';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class PomodoroRepository extends BaseRepository<PomodoroSessionRecord> {
  constructor(db: VeroquestDB) {
    super(db.pomodoroSessions);
  }

  async getByProfileId(profileId: string): Promise<PomodoroSessionRecord[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }
}
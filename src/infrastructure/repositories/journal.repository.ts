import type { JournalEntry } from '../../domain/journal/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class JournalRepository extends BaseRepository<JournalEntry> {
  constructor(db: VeroquestDB) {
    super(db.journalEntries);
  }

  async getByProfileId(profileId: string): Promise<JournalEntry[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByProfileIdAndDate(profileId: string, localDate: string): Promise<JournalEntry[]> {
    return this.table
      .where('[profileId+localDate]')
      .equals([profileId, localDate])
      .toArray();
  }
}
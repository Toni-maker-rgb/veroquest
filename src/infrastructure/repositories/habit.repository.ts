import type { Habit, HabitLog } from '../../domain/habit/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class HabitRepository extends BaseRepository<Habit> {
  constructor(db: VeroquestDB) {
    super(db.habits);
  }

  async getByProfileId(profileId: string): Promise<Habit[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }
}

export class HabitLogRepository extends BaseRepository<HabitLog> {
  constructor(db: VeroquestDB) {
    super(db.habitLogs);
  }

  async getByHabitId(habitId: string): Promise<HabitLog[]> {
    return this.table.where('habitId').equals(habitId).toArray();
  }

  async getByProfileIdAndDate(profileId: string, localDate: string): Promise<HabitLog[]> {
    return this.table
      .where('[profileId+localDate]')
      .equals([profileId, localDate])
      .toArray();
  }
}
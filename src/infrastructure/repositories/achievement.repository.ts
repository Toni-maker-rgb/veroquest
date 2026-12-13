import type { Achievement, UserAchievement } from '../../domain/achievement/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class AchievementRepository extends BaseRepository<Achievement> {
  constructor(db: VeroquestDB) {
    super(db.achievements);
  }

  async getByCode(code: string): Promise<Achievement | undefined> {
    return this.table.where('code').equals(code).first();
  }
}

export class UserAchievementRepository extends BaseRepository<UserAchievement> {
  constructor(db: VeroquestDB) {
    super(db.userAchievements);
  }

  async getByProfileId(profileId: string): Promise<UserAchievement[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getByProfileIdAndCode(profileId: string, code: string): Promise<UserAchievement | undefined> {
    return this.table
      .where('[profileId+achievementCode]')
      .equals([profileId, code])
      .first();
  }
}
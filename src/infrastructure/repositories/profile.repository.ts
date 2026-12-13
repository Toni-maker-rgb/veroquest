import type { Profile } from '../../domain/profile/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class ProfileRepository extends BaseRepository<Profile> {
  constructor(db: VeroquestDB) {
    super(db.profiles);
  }

  async getActive(): Promise<Profile[]> {
    return this.table.filter((p) => !p.archivedAt).toArray();
  }
}
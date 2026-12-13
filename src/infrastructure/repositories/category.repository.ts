import type { Category } from '../../domain/category/types';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class CategoryRepository extends BaseRepository<Category> {
  constructor(db: VeroquestDB) {
    super(db.categories);
  }

  async getByProfileId(profileId: string): Promise<Category[]> {
    return this.table.where('profileId').equals(profileId).toArray();
  }

  async getActive(profileId: string): Promise<Category[]> {
    return this.table
      .where('profileId')
      .equals(profileId)
      .and((c) => !c.archivedAt)
      .toArray();
  }
}
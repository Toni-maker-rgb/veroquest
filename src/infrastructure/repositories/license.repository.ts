import type { LicenseRecord } from '../database/db';
import type { VeroquestDB } from '../database/db';
import { BaseRepository } from './base.repository';

export class LicenseRepository extends BaseRepository<LicenseRecord> {
  constructor(db: VeroquestDB) {
    super(db.licenses);
  }

  async getBySku(sku: string): Promise<LicenseRecord[]> {
    return this.table.where('sku').equals(sku).toArray();
  }

  async getActive(): Promise<LicenseRecord[]> {
    return this.table.filter((l) => !!l.activatedAt).toArray();
  }
}
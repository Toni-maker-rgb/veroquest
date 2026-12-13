import type { VeroquestDB } from '../../infrastructure/database/db';

export interface ProfileServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface ProfileDeletionResult {
  profileId: string;
  deleted: boolean;
  purgedTables: string[];
  warnings: string[];
  activeProfileId: string | null;
}

export interface DemoResetResult {
  profileId: string;
  purgedTables: string[];
  reseededCategories: number;
}
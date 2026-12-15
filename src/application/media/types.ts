import type { VeroquestDB } from '../../infrastructure/database/db';
import type { MediaMeta } from '../../domain/journal/types';

export interface MediaServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface MediaUploadResult {
  meta: MediaMeta;
  rejected: false;
}

export interface MediaRejection {
  rejected: true;
  reason: string;
}

export type UploadOutcome = MediaUploadResult | MediaRejection;

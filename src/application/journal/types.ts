import type { VeroquestDB } from '../../infrastructure/database/db';
import type { JournalEntry } from '../../domain/journal/types';

export interface JournalServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface EntryActionResult {
  entry: JournalEntry;
  changed: boolean;
}

export interface JournalRangeView {
  from: string;
  to: string;
  entries: JournalEntry[];
  count: number;
  withMedia: number;
  withLinks: number;
}
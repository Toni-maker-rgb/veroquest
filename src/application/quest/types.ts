import type { VeroquestDB } from '../../infrastructure/database/db';
import type { Quest } from '../../domain/quest/types';

export interface QuestServiceDeps {
  db: VeroquestDB;
  nowISO: () => string;
  newId: () => string;
}

export interface QuestActionResult {
  quest: Quest;
  changed: boolean;
  awarded: boolean;
  totalXp: number;
  level: number;
}

export interface QuestSyncResult {
  updated: number;
  completed: number;
  totalXp: number;
}
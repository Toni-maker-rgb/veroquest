import type { VeroquestDB } from '../database/db';
import type { LegacyAppState } from './legacy-types';
import {
  makeProfileId, mapLegacyToAchievements, mapLegacyMetadata, mapLegacyProgressEvent,
  mapLegacyToGoals, mapLegacyToHabits, mapLegacyToJournal, mapLegacyToProfile, mapLegacyToTasks
} from './mapper';
import { seedSystemCategories } from '../../domain/category/category';

export interface MigrationResult {
  profileId: string;
  profile: boolean;
  categories: number;
  goals: number;
  habits: number;
  habitLogs: number;
  tasks: number;
  achievements: number;
  journal: number;
  progressEvent: boolean;
  metadata: boolean;
}

export function validateLegacyShape(raw: unknown): LegacyAppState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Legacy state must be an object');
  return raw as LegacyAppState;
}

export async function migrateLegacyToV1(
  db: VeroquestDB, raw: unknown, fallbackProfileId: string, nowISO: string
): Promise<MigrationResult> {
  const state = validateLegacyShape(raw);
  const profileId = makeProfileId(state, fallbackProfileId);

  const profile = mapLegacyToProfile(state, profileId, nowISO);
  const goals = mapLegacyToGoals(state, profileId, nowISO);
  const { habits, logs } = mapLegacyToHabits(state, profileId, nowISO);
  const tasks = mapLegacyToTasks(state, profileId, nowISO);
  const achievements = mapLegacyToAchievements(state, profileId, nowISO);
  const journal = mapLegacyToJournal(state, profileId, nowISO);
  const progressEvent = mapLegacyProgressEvent(state, profileId, nowISO);
  const metadata = mapLegacyMetadata(state, nowISO);
  const categories = seedSystemCategories(profileId, nowISO);

  await db.transaction('rw', [
    db.profiles, db.categories, db.goals, db.habits, db.habitLogs,
    db.tasks, db.userAchievements, db.journalEntries, db.progressEvents, db.metadata
  ], async () => {
    await db.profiles.put(profile);
    await db.categories.bulkPut(categories);
    if (goals.length) await db.goals.bulkPut(goals);
    if (habits.length) await db.habits.bulkPut(habits);
    if (logs.length) await db.habitLogs.bulkPut(logs);
    if (tasks.length) await db.tasks.bulkPut(tasks);
    if (achievements.length) await db.userAchievements.bulkPut(achievements);
    if (journal.length) await db.journalEntries.bulkPut(journal);
    if (progressEvent) await db.progressEvents.put(progressEvent);
    await db.metadata.put(metadata);
  });

  return {
    profileId,
    profile: true,
    categories: categories.length,
    goals: goals.length,
    habits: habits.length,
    habitLogs: logs.length,
    tasks: tasks.length,
    achievements: achievements.length,
    journal: journal.length,
    progressEvent: !!progressEvent,
    metadata: true
  };
}

import type { Profile, ProfileDeletionPlan, ProfilePatch, ProfileSettings } from '../../domain/profile/types';
import {
  archiveProfile,
  createDemoProfile,
  createProfile,
  listProfiles,
  planDemoReset,
  planProfileDeletion,
  restoreProfile,
  selectActiveProfile,
  updateProfile
} from '../../domain/profile/profile';
import { seedSystemCategories } from '../../domain/category/category';
import { seedDemoContent } from './demo-seed';
import type { DemoResetResult, ProfileDeletionResult, ProfileServiceDeps } from './types';

const ACTIVE_KEY = 'activeProfileId';

export const PROFILE_SCOPED_TABLES = [
  'tasks', 'taskEvents', 'habits', 'habitLogs', 'categories', 'quests', 'goals', 'journalEntries',
  'userAchievements', 'progressEvents', 'media', 'pomodoroSessions', 'settings', 'syncQueue'
];

export class ProfileService {
  constructor(private readonly deps: ProfileServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private now(): string {
    return this.deps.nowISO();
  }

  async list(): Promise<Profile[]> {
    return listProfiles(await this.db.profiles.toArray());
  }

  async getActiveProfileId(): Promise<string | null> {
    const rec = await this.db.metadata.get(ACTIVE_KEY);
    if (!rec) return null;
    try {
      const parsed: unknown = JSON.parse(rec.value);
      return typeof parsed === 'string' ? parsed : null;
    } catch {
      return null;
    }
  }

  private async setActive(id: string | null): Promise<void> {
    if (id === null) {
      await this.db.metadata.delete(ACTIVE_KEY);
      return;
    }
    await this.db.metadata.put({ key: ACTIVE_KEY, value: JSON.stringify(id), updatedAt: this.now() });
  }

  async create(name: string, settings?: Partial<ProfileSettings>): Promise<Profile> {
    const profile = createProfile(this.deps.newId(), { name, settings }, this.now());
    const categories = seedSystemCategories(profile.id, this.now());
    await this.db.transaction('rw', [this.db.profiles, this.db.categories, this.db.metadata], async () => {
      await this.db.profiles.add(profile);
      await this.db.categories.bulkAdd(categories);
      const active = await this.getActiveProfileId();
      if (!active) await this.setActive(profile.id);
    });
    return profile;
  }

  async createDemo(): Promise<Profile> {
    const profile = createDemoProfile(this.deps.newId(), this.now());
    const categories = seedSystemCategories(profile.id, this.now());
      await this.db.transaction('rw', [
      this.db.profiles, this.db.categories, this.db.metadata,
      this.db.tasks, this.db.taskEvents, this.db.habits, this.db.habitLogs,
      this.db.goals, this.db.journalEntries, this.db.progressEvents
    ], async () => {
      await this.db.profiles.add(profile);
      await this.db.categories.bulkAdd(categories);
      await seedDemoContent(this.db, profile.id, profile.settings.language, this.now(), this.deps.newId);
      const active = await this.getActiveProfileId();
      if (!active) await this.setActive(profile.id);
    });
    return profile;
  }

  async switch(targetId: string): Promise<{ activeId: string; changed: boolean }> {
    const profiles = await this.db.profiles.toArray();
    const current = (await this.getActiveProfileId()) ?? '';
    const result = selectActiveProfile(profiles, current, targetId);
    if (result.changed) await this.setActive(result.activeId);
    return result;
  }

  async update(id: string, patch: ProfilePatch): Promise<{ profile: Profile; changed: boolean }> {
    const existing = await this.db.profiles.get(id);
    if (!existing) throw new Error('Unknown profile');
    const result = updateProfile(existing, patch, this.now());
    if (result.changed) await this.db.profiles.put(result.profile);
    return result;
  }

  async archive(id: string): Promise<{ profile: Profile; changed: boolean }> {
    const active = await this.getActiveProfileId();
    if (active === id) throw new Error('Switch to another profile before archiving the active one');
    const existing = await this.db.profiles.get(id);
    if (!existing) throw new Error('Unknown profile');
    const result = archiveProfile(existing, this.now());
    if (result.changed) await this.db.profiles.put(result.profile);
    return result;
  }

  async restore(id: string): Promise<{ profile: Profile; changed: boolean }> {
    const existing = await this.db.profiles.get(id);
    if (!existing) throw new Error('Unknown profile');
    const result = restoreProfile(existing, this.now());
    if (result.changed) await this.db.profiles.put(result.profile);
    return result;
  }

  async planDeletion(id: string): Promise<ProfileDeletionPlan> {
    const profiles = await this.db.profiles.toArray();
    const active = (await this.getActiveProfileId()) ?? '';
    return planProfileDeletion(profiles, active, id, true);
  }

  private async purgeProfileData(id: string): Promise<void> {
    await this.db.tasks.where('profileId').equals(id).delete();
    await this.db.taskEvents.where('profileId').equals(id).delete();
    await this.db.habits.where('profileId').equals(id).delete();
    await this.db.habitLogs.where('profileId').equals(id).delete();
    await this.db.categories.where('profileId').equals(id).delete();
    await this.db.quests.where('profileId').equals(id).delete();
    await this.db.goals.where('profileId').equals(id).delete();
    await this.db.journalEntries.where('profileId').equals(id).delete();
    await this.db.userAchievements.where('profileId').equals(id).delete();
    await this.db.progressEvents.where('profileId').equals(id).delete();
    await this.db.media.where('profileId').equals(id).delete();
    await this.db.pomodoroSessions.where('profileId').equals(id).delete();
    await this.db.settings.where('profileId').equals(id).delete();
    await this.db.syncQueue.where('profileId').equals(id).delete();
  }

  async delete(id: string, confirmed: boolean): Promise<ProfileDeletionResult> {
    const profiles = await this.db.profiles.toArray();
    const active = (await this.getActiveProfileId()) ?? '';
    planProfileDeletion(profiles, active, id, confirmed);

    await this.db.transaction('rw', [
      this.db.profiles, this.db.taskEvents, this.db.tasks, this.db.habits, this.db.habitLogs,
      this.db.categories, this.db.quests, this.db.goals, this.db.journalEntries,
      this.db.userAchievements, this.db.progressEvents, this.db.media,
      this.db.pomodoroSessions, this.db.settings, this.db.syncQueue, this.db.metadata
    ], async () => {
      await this.purgeProfileData(id);
      await this.db.profiles.delete(id);
    });

    const remaining = await this.db.profiles.count();
    if (remaining === 0 || id === active) await this.setActive(null);

    return {
      profileId: id,
      deleted: true,
      purgedTables: PROFILE_SCOPED_TABLES.slice(),
      warnings: [],
      activeProfileId: await this.getActiveProfileId()
    };
  }

  async resetDemo(id: string): Promise<DemoResetResult> {
    const existing = await this.db.profiles.get(id);
    if (!existing) throw new Error('Unknown profile');
    planDemoReset(existing);

    const categories = seedSystemCategories(id, this.now());
    await this.db.transaction('rw', [
      this.db.tasks, this.db.taskEvents, this.db.habits, this.db.habitLogs, this.db.categories,
      this.db.quests, this.db.goals, this.db.journalEntries, this.db.userAchievements,
      this.db.progressEvents, this.db.media, this.db.pomodoroSessions,
      this.db.settings, this.db.syncQueue
    ], async () => {
      await this.purgeProfileData(id);
      await this.db.categories.bulkAdd(categories);
      await seedDemoContent(this.db, id, existing.settings.language, this.now(), this.deps.newId);
    });

    return {
      profileId: id,
      purgedTables: PROFILE_SCOPED_TABLES.slice(),
      reseededCategories: categories.length
    };
  }
}
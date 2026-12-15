import type { VeroquestDB } from '../../infrastructure/database/db';
import type { ExportPayload } from './types';

export class ExportService {
  constructor(private readonly db: VeroquestDB, private readonly profileId: string) {}

  async exportData(): Promise<ExportPayload> {
    const profile = await this.db.profiles.get(this.profileId);
    if (!profile) throw new Error('Profile not found');

    const tasks = await this.db.tasks.where('profileId').equals(this.profileId).toArray();
    const taskEvents = await this.db.taskEvents.where('profileId').equals(this.profileId).toArray();
    const habits = await this.db.habits.where('profileId').equals(this.profileId).toArray();
    const habitLogs = await this.db.habitLogs.where('profileId').equals(this.profileId).toArray();
    const categories = await this.db.categories.where('profileId').equals(this.profileId).toArray();
    const quests = await this.db.quests.where('profileId').equals(this.profileId).toArray();
    const goals = await this.db.goals.where('profileId').equals(this.profileId).toArray();
    const progressEvents = await this.db.progressEvents.where('profileId').equals(this.profileId).toArray();
    const userAchievements = await this.db.userAchievements.where('profileId').equals(this.profileId).toArray();
    const journalEntries = await this.db.journalEntries.where('profileId').equals(this.profileId).toArray();
    const pomodoroSessions = await this.db.pomodoroSessions.where('profileId').equals(this.profileId).toArray();
    const settings = await this.db.settings.where('profileId').equals(this.profileId).toArray();
    
    const mediaRecords = await this.db.media.where('profileId').equals(this.profileId).toArray();
    const media = mediaRecords.map(m => ({
      id: m.id,
      profileId: m.profileId,
      mimeType: m.mimeType,
      size: m.size,
      createdAt: m.createdAt,
      fileName: m.fileName,
      dataBase64: this.uint8ArrayToBase64(m.data)
    }));

    return {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      profileId: this.profileId,
      profile,
      tasks,
      taskEvents,
      habits,
      habitLogs,
      categories,
      quests,
      goals,
      progressEvents,
      userAchievements,
      journalEntries,
      media,
      pomodoroSessions,
      settings
    };
  }

   async importData(payload: ExportPayload): Promise<void> {
    if (payload.version !== '1.0.0') {
      throw new Error('Unsupported export version: ' + payload.version);
    }

    const tables = [
      this.db.profiles, this.db.tasks, this.db.taskEvents, this.db.habits, this.db.habitLogs,
      this.db.categories, this.db.quests, this.db.goals, this.db.progressEvents,
      this.db.userAchievements, this.db.journalEntries, this.db.media, this.db.pomodoroSessions, this.db.settings
    ];

    await this.db.transaction('rw', tables, async () => {
      await this.db.tasks.where('profileId').equals(this.profileId).delete();
      await this.db.taskEvents.where('profileId').equals(this.profileId).delete();
      await this.db.habits.where('profileId').equals(this.profileId).delete();
      await this.db.habitLogs.where('profileId').equals(this.profileId).delete();
      await this.db.categories.where('profileId').equals(this.profileId).delete();
      await this.db.quests.where('profileId').equals(this.profileId).delete();
      await this.db.goals.where('profileId').equals(this.profileId).delete();
      await this.db.progressEvents.where('profileId').equals(this.profileId).delete();
      await this.db.userAchievements.where('profileId').equals(this.profileId).delete();
      await this.db.journalEntries.where('profileId').equals(this.profileId).delete();
      await this.db.media.where('profileId').equals(this.profileId).delete();
      await this.db.pomodoroSessions.where('profileId').equals(this.profileId).delete();
      await this.db.settings.where('profileId').equals(this.profileId).delete();

      await this.db.profiles.put(payload.profile);

      if (payload.tasks.length) await this.db.tasks.bulkPut(payload.tasks);
      if (payload.taskEvents.length) await this.db.taskEvents.bulkPut(payload.taskEvents);
      if (payload.habits.length) await this.db.habits.bulkPut(payload.habits);
      if (payload.habitLogs.length) await this.db.habitLogs.bulkPut(payload.habitLogs);
      if (payload.categories.length) await this.db.categories.bulkPut(payload.categories);
      if (payload.quests.length) await this.db.quests.bulkPut(payload.quests);
      if (payload.goals.length) await this.db.goals.bulkPut(payload.goals);
      if (payload.progressEvents.length) await this.db.progressEvents.bulkPut(payload.progressEvents);
      if (payload.userAchievements.length) await this.db.userAchievements.bulkPut(payload.userAchievements);
      if (payload.journalEntries.length) await this.db.journalEntries.bulkPut(payload.journalEntries);
      if (payload.pomodoroSessions.length) await this.db.pomodoroSessions.bulkPut(payload.pomodoroSessions);
      if (payload.settings.length) await this.db.settings.bulkPut(payload.settings);
      
      if (payload.media.length) {
        const mediaRecords = payload.media.map(m => ({
          id: m.id,
          profileId: m.profileId,
          mimeType: m.mimeType,
          size: m.size,
          createdAt: m.createdAt,
          fileName: m.fileName,
          data: this.base64ToUint8Array(m.dataBase64)
        }));
        await this.db.media.bulkPut(mediaRecords);
      }
    });
  }

  private uint8ArrayToBase64(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.length;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private base64ToUint8Array(base64: string): Uint8Array {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
}

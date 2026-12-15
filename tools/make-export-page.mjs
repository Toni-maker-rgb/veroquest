import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/application/export/types.ts': `import type { Profile } from '../../domain/profile/types';
import type { Task, TaskEvent } from '../../domain/task/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Category } from '../../domain/category/types';
import type { Quest } from '../../domain/quest/types';
import type { Goal } from '../../domain/goal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { UserAchievement } from '../../domain/achievement/types';
import type { JournalEntry } from '../../domain/journal/types';
import type { PomodoroSessionRecord, SettingsRecord } from '../../infrastructure/database/db';

export interface ExportMedia {
  id: string;
  profileId: string;
  mimeType: string;
  size: number;
  createdAt: string;
  fileName?: string;
  dataBase64: string;
}

export interface ExportPayload {
  version: string;
  exportedAt: string;
  profileId: string;
  profile: Profile;
  tasks: Task[];
  taskEvents: TaskEvent[];
  habits: Habit[];
  habitLogs: HabitLog[];
  categories: Category[];
  quests: Quest[];
  goals: Goal[];
  progressEvents: ProgressEvent[];
  userAchievements: UserAchievement[];
  journalEntries: JournalEntry[];
  media: ExportMedia[];
  pomodoroSessions: PomodoroSessionRecord[];
  settings: SettingsRecord[];
}
`,

'src/application/export/export-service.ts': `import type { VeroquestDB } from '../../infrastructure/database/db';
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

    await this.db.transaction('rw', 
      this.db.profiles, this.db.tasks, this.db.taskEvents, this.db.habits, this.db.habitLogs,
      this.db.categories, this.db.quests, this.db.goals, this.db.progressEvents,
      this.db.userAchievements, this.db.journalEntries, this.db.media, this.db.pomodoroSessions, this.db.settings,
      async () => {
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
      }
    );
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
`,

'src/features/ui/labels.ts': `export const L = {
  hero: '\\u0413\\u0435\\u0440\\u043E\\u0439',
  tasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438',
  habits: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goals: '\\u0426\\u0435\\u043B\\u0438',
  calendar: '\\u041A\\u0430\\u043B\\u0435\\u043D\\u0434\\u0430\\u0440\\u044C',
  quests: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u044B',
  journal: '\\u0414\\u043D\\u0435\\u0432\\u043D\\u0438\\u043A',
  settings: '\\u041D\\u0430\\u0441\\u0442\\u0440\\u043E\\u0439\\u043A\\u0438',
  add: '\\u0414\\u043E\\u0431\\u0430\\u0432\\u0438\\u0442\\u044C',
  save: '\\u0421\\u043E\\u0445\\u0440\\u0430\\u043D\\u0438\\u0442\\u044C',
  edit: '\\u0420\\u0435\\u0434\\u0430\\u043A\\u0442\\u0438\\u0440\\u043E\\u0432\\u0430\\u0442\\u044C',
  archive: '\\u0410\\u0440\\u0445\\u0438\\u0432',
  cancel: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0430',
  delete: '\\u0423\\u0434\\u0430\\u043B\\u0438\\u0442\\u044C',
  upload: '\\u0417\\u0430\\u0433\\u0440\\u0443\\u0437\\u0438\\u0442\\u044C',
  remove: '\\u0423\\u0431\\u0440\\u0430\\u0442\\u044C',
  search: '\\u041F\\u043E\\u0438\\u0441\\u043A',
  complete: '\\u0412\\u044B\\u043F\\u043E\\u043B\\u043D\\u0438\\u0442\\u044C',
  undo: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  start: '\\u041D\\u0430\\u0447\\u0430\\u0442\\u044C',
  cancelQuest: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  plus: '+',
  minus: '\\u2212',
  taskPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0437\\u0430\\u0434\\u0430\\u0447\\u0438',
  habitPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goalPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0446\\u0435\\u043B\\u0438',
  searchPlaceholder: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0438...',
  entryPlaceholder: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0438...',
  titlePlaceholder: '\\u0417\\u0430\\u0433\\u043E\\u043B\\u043E\\u0432\\u043E\\u043A (\\u043D\\u0435\\u043E\\u0431\\u044F\\u0437\\u0430\\u0442\\u0435\\u043B\\u044C\\u043D\\u043E)',
  noTasks: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u0434\\u0430\\u0447',
  noHabits: '\\u041D\\u0435\\u0442 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u0435\\u043A',
  noGoals: '\\u041D\\u0435\\u0442 \\u0446\\u0435\\u043B\\u0435\\u0439',
  noQuests: '\\u041D\\u0435\\u0442 \\u043A\\u0432\\u0435\\u0441\\u0442\\u043E\\u0432',
  noEntries: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0435\\u0439',
  noFiles: '\\u041D\\u0435\\u0442 \\u0444\\u0430\\u0439\\u043B\\u043E\\u0432',
  loadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438',
  uploadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438 \\u0444\\u0430\\u0439\\u043B\\u0430',
  uploadRejected: '\\u0424\\u0430\\u0439\\u043B \\u043E\\u0442\\u043A\\u043B\\u043E\\u043D\\u0451\\u043D',
  emptyRequired: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u043D\\u0435 \\u0434\\u043E\\u043B\\u0436\\u0435\\u043D \\u0431\\u044B\\u0442\\u044C \\u043F\\u0443\\u0441\\u0442\\u044B\\u043C',
  active: '\\u0430\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0445',
  streak: '\\u0441\\u0435\\u0440\\u0438\\u044F',
  overdue: '\\u043F\\u0440\\u043E\\u0441\\u0440\\u043E\\u0447\\u0435\\u043D\\u043E',
  archived: '\\u0430\\u0440\\u0445\\u0438\\u0432',
  fromTemplate: '\\u0418\\u0437 \\u0448\\u0430\\u0431\\u043B\\u043E\\u043D\\u0430',
  available: '\\u0414\\u043E\\u0441\\u0442\\u0443\\u043F\\u043D\\u044B\\u0435',
  activeTitle: '\\u0410\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0435',
  historyTitle: '\\u0418\\u0441\\u0442\\u043E\\u0440\\u0438\\u044F',
  linkTo: '\\u041F\\u0440\\u0438\\u0432\\u044F\\u0437\\u0430\\u0442\\u044C \\u043A',
  linkedTasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0430\\u043C',
  linkedGoals: '\\u0426\\u0435\\u043B\\u044F\\u043C',
  linkedQuests: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u0430\\u043C',
  pomodoro: '\\u0422\\u0430\\u0439\\u043C\\u0435\\u0440 \\u0444\\u043E\\u043A\\u0443\\u0441\\u0430',
  pomodoroFocus: '\\u0424\\u043E\\u043A\\u0443\\u0441',
  pomodoroShortBreak: '\\u041A\\u043E\\u0440\\u043E\\u0442\\u043A\\u0438\\u0439 \\u043F\\u0435\\u0440\\u0435\\u0440\\u044B\\u0432',
  pomodoroLongBreak: '\\u0414\\u043B\\u0438\\u043D\\u043D\\u044B\\u0439 \\u043F\\u0435\\u0440\\u0435\\u0440\\u044B\\u0432',
  pomodoroStart: '\\u041D\\u0430\\u0447\\u0430\\u0442\\u044C \\u0444\\u043E\\u043A\\u0443\\u0441',
  pomodoroStop: '\\u041E\\u0441\\u0442\\u0430\\u043D\\u043E\\u0432\\u0438\\u0442\\u044C',
  pomodoroComplete: '\\u0417\\u0430\\u0432\\u0435\\u0440\\u0448\\u0438\\u0442\\u044C',
  pomodoroSessions: '\\u0441\\u0435\\u0441\\u0441\\u0438\\u0439',
  pomodoroMinutes: '\\u043C\\u0438\\u043D\\u0443\\u0442',
  exportData: '\\u042D\\u043A\\u0441\\u043F\\u043E\\u0440\\u0442 \\u0434\\u0430\\u043D\\u043D\\u044B\\u0445',
  downloadBackup: '\\u0421\\u043A\\u0430\\u0447\\u0430\\u0442\\u044C \\u0440\\u0435\\u0437\\u0435\\u0440\\u0432\\u043D\\u0443\\u044E \\u043A\\u043E\\u043F\\u0438\\u044E',
  importData: '\\u0418\\u043C\\u043F\\u043E\\u0440\\u0442 \\u0434\\u0430\\u043D\\u043D\\u044B\\u0445',
  confirmImport: '\\u0412\\u043D\\u0438\\u043C\\u0430\\u043D\\u0438\\u0435: \\u044D\\u0442\\u043E \\u0437\\u0430\\u043C\\u0435\\u043D\\u0438\\u0442 \\u0432\\u0441\\u0435 \\u0442\\u0435\\u043A\\u0443\\u0449\\u0438\\u0435 \\u0434\\u0430\\u043D\\u043D\\u044B\\u0435. \\u041F\\u0440\\u043E\\u0434\\u043E\\u043B\\u0436\\u0438\\u0442\\u044C?',
  importSuccess: '\\u0414\\u0430\\u043D\\u043D\\u044B\\u0435 \\u0443\\u0441\\u043F\\u0435\\u0448\\u043D\\u043E \\u0432\\u043E\\u0441\\u0441\\u0442\\u0430\\u043D\\u043E\\u0432\\u043B\\u0435\\u043D\\u044B',
  dangerZone: '\\u041E\\u043F\\u0430\\u0441\\u043D\\u0430\\u044F \\u0437\\u043E\\u043D\\u0430',
  deleteProfile: '\\u0423\\u0434\\u0430\\u043B\\u0438\\u0442\\u044C \\u043F\\u0440\\u043E\\u0444\\u0438\\u043B\\u044C',
  confirmDelete: '\\u0412\\u044B \\u0443\\u0432\\u0435\\u0440\\u0435\\u043D\\u044B? \\u042D\\u0442\\u043E \\u0434\\u0435\\u0439\\u0441\\u0442\\u0432\\u0438\\u0435 \\u043D\\u0435\\u043E\\u0431\\u0440\\u0430\\u0442\\u0438\\u043C\\u043E.',
  confirmDeleteReally: '\\u0412\\u041D\\u0418\\u041C\\u0410\\u041D\\u0418\\u0415: \\u0412\\u0441\\u0435 \\u0434\\u0430\\u043D\\u043D\\u044B\\u0435 \\u0431\\u0443\\u0434\\u0443\\u0442 \\u0423\\u0414\\u0410\\u041B\\u0415\\u041D\\u042B \\u043D\\u0430\\u0432\\u0441\\u0435\\u0433\\u0434\\u0430. \\u041F\\u0440\\u043E\\u0434\\u043E\\u043B\\u0436\\u0438\\u0442\\u044C?'
};
`,

'src/pages/SettingsPage.ts': `import type { AppContext } from '../app/bootstrap';
import { ExportService } from '../application/export/export-service';
import { clear, el, button, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderSettingsPage(
  container: HTMLElement, ctx: AppContext
): Promise<void> {
  clear(container);
  try {
    container.append(el('h1', undefined, L.settings));

    const section = (title: string) => {
      const div = el('div', 'settings-section');
      div.style.marginBottom = '24px';
      div.append(el('h2', undefined, title));
      return div;
    };

    const exportSec = section(L.exportData);
    const exportBtn = button(L.downloadBackup, 'act', async () => {
      try {
        const service = new ExportService(ctx.db, ctx.profileId);
        const payload = await service.exportData();
        const json = JSON.stringify(payload, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'veroquest-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.append(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        showError(container, L.loadError, err);
      }
    });
    exportSec.append(exportBtn);
    container.append(exportSec);

    const importSec = section(L.importData);
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'application/json';
    fileInput.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      if (!confirm(L.confirmImport)) {
        fileInput.value = '';
        return;
      }
      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        const service = new ExportService(ctx.db, ctx.profileId);
        await service.importData(payload);
        alert(L.importSuccess);
        window.location.reload();
      } catch (err) {
        showError(container, L.loadError, err);
        fileInput.value = '';
      }
    });
    importSec.append(fileInput);
    container.append(importSec);

    const deleteSec = section(L.dangerZone);
    const deleteBtn = button(L.deleteProfile, 'act', async () => {
      if (!confirm(L.confirmDelete)) return;
      if (!confirm(L.confirmDeleteReally)) return;
      try {
        await ctx.db.transaction('rw', 
          ctx.db.profiles, ctx.db.tasks, ctx.db.taskEvents, ctx.db.habits, ctx.db.habitLogs,
          ctx.db.categories, ctx.db.quests, ctx.db.goals, ctx.db.progressEvents,
          ctx.db.userAchievements, ctx.db.journalEntries, ctx.db.media, ctx.db.pomodoroSessions, ctx.db.settings,
          async () => {
            await ctx.db.tasks.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.taskEvents.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.habits.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.habitLogs.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.categories.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.quests.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.goals.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.progressEvents.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.userAchievements.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.journalEntries.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.media.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.pomodoroSessions.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.settings.where('profileId').equals(ctx.profileId).delete();
            await ctx.db.profiles.delete(ctx.profileId);
          }
        );
        window.location.reload();
      } catch (err) {
        showError(container, L.loadError, err);
      }
    });
    deleteBtn.style.background = 'var(--red)';
    deleteBtn.style.color = '#fff';
    deleteSec.append(deleteBtn);
    container.append(deleteSec);

  } catch (err) {
    showError(container, L.loadError, err);
  }
}
`,

'src/router.ts': `export type RouteName = 'dashboard' | 'calendar' | 'tasks' | 'habits' | 'goals' | 'quests' | 'journal' | 'settings';

export interface Route { name: RouteName; path: string; title: string }

export const routes: Route[] = [
  { name: 'dashboard', path: '/', title: '\\u0413\\u043B\\u0430\\u0432\\u043D\\u0430\\u044F' },
  { name: 'tasks', path: '/tasks', title: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438' },
  { name: 'habits', path: '/habits', title: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438' },
  { name: 'goals', path: '/goals', title: '\\u0426\\u0435\\u043B\\u0438' },
  { name: 'quests', path: '/quests', title: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u044B' },
  { name: 'journal', path: '/journal', title: '\\u0414\\u043D\\u0435\\u0432\\u043D\\u0438\\u043A' },
  { name: 'calendar', path: '/calendar', title: '\\u041A\\u0430\\u043B\\u0435\\u043D\\u0434\\u0430\\u0440\\u044C' },
  { name: 'settings', path: '/settings', title: '\\u041D\\u0430\\u0441\\u0442\\u0440\\u043E\\u0439\\u043A\\u0438' }
];

export function getCurrentRoute(): Route {
  const path = window.location.pathname;
  return routes.find((r) => r.path === path) || routes[0];
}

export function navigate(path: string): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
`,

'src/main.ts': `import './features/ui/ui.css';
import './features/ui/journal.css';
import './features/ui/calendar.css';
import './features/ui/pomodoro.css';
import { bootstrap, type AppContext } from './app/bootstrap';
import { getCurrentRoute } from './router';
import { renderNavBar } from './components/NavBar';
import { renderDashboardPage } from './pages/DashboardPage';
import { renderTasksPage } from './pages/TasksPage';
import { renderHabitsPage } from './pages/HabitsPage';
import { renderGoalsPage } from './pages/GoalsPage';
import { renderCalendarPage } from './pages/CalendarPage';
import { renderQuestsPage } from './pages/QuestsPage';
import { renderJournalPage } from './pages/JournalPage';
import { renderSettingsPage } from './pages/SettingsPage';
import { clear, el, showError } from './features/ui/dom';
import { L } from './features/ui/labels';

async function renderApp(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;
  clear(app);

  let ctx: AppContext;
  try {
    ctx = await bootstrap();
  } catch (err) {
    showError(app, L.loadError, err);
    return;
  }

  const nav = el('div');
  nav.id = 'navbar';
  const page = el('div');
  page.id = 'page';
  app.append(nav, page);

  renderNavBar(nav);
  const route = getCurrentRoute();
  document.title = 'Veroquest - ' + route.title;

  const rerender = (): void => { void renderApp(); };

  switch (route.name) {
    case 'tasks':
      await renderTasksPage(page, ctx, rerender);
      break;
    case 'habits':
      await renderHabitsPage(page, ctx, rerender);
      break;
    case 'goals':
      await renderGoalsPage(page, ctx, rerender);
      break;
    case 'quests':
      await renderQuestsPage(page, ctx, rerender);
      break;
    case 'journal':
      await renderJournalPage(page, ctx, rerender);
      break;
    case 'calendar':
      await renderCalendarPage(page, ctx, rerender);
      break;
    case 'settings':
      await renderSettingsPage(page, ctx);
      break;
    default:
      await renderDashboardPage(page, ctx, rerender);
  }
}

window.addEventListener('popstate', () => { void renderApp(); });
void renderApp();
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content, 'utf8');
  console.log('WRITE ' + rel);
}
console.log('Export/Import feature created (6 files, ASCII-only).');
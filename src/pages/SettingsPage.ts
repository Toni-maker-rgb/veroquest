import type { AppContext } from '../app/bootstrap';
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
        const tables = [
          ctx.db.profiles, ctx.db.tasks, ctx.db.taskEvents, ctx.db.habits, ctx.db.habitLogs,
          ctx.db.categories, ctx.db.quests, ctx.db.goals, ctx.db.progressEvents,
          ctx.db.userAchievements, ctx.db.journalEntries, ctx.db.media, ctx.db.pomodoroSessions, ctx.db.settings
        ];

        await ctx.db.transaction('rw', tables, async () => {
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
        });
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
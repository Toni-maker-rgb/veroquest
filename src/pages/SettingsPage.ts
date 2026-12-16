import type { AppContext } from '../app/bootstrap';
import { ExportService } from '../application/export/export-service';
import { downloadBackup } from '../features/settings/backup';
import { renderProfilesSection } from '../features/settings/profiles-section';
import { renderProfileSettingsSection } from '../features/settings/profile-settings-section';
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
      await downloadBackup(ctx);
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
    await renderProfilesSection(container, ctx);
    await renderProfileSettingsSection(container, ctx);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
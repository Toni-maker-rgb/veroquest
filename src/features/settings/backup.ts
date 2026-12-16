import type { AppContext } from '../../app/bootstrap';
import { ExportService } from '../../application/export/export-service';

export async function downloadBackup(ctx: AppContext): Promise<void> {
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
}
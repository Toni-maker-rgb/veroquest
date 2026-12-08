import type { PhotoRecord } from '../../domain/types.ts';
import { openMedia } from '../../infrastructure/indexed-db/idb.ts';
import { uid } from '../../security/validation/validation.ts';
import { dateStr, dayNow, parseDate } from '../../domain/time.ts';
import { ensureDay } from '../../domain/progression/daily.ts';
import { S, commit } from '../../app/app-state.ts';
import { checkAch } from '../../domain/achievements/achievements.ts';
import { getUi } from '../../ui/ui-state.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound } from '../../ui/components/feedback.ts';

export async function photoPut(rec: PhotoRecord): Promise<void> {
  const db = await openMedia();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').put(rec);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function photoList(day?: string): Promise<PhotoRecord[]> {
  try {
    const db = await openMedia();
    const all = await new Promise<PhotoRecord[]>((res, rej) => {
      const rq = db.transaction('photos').objectStore('photos').getAll();
      rq.onsuccess = () => res((rq.result as PhotoRecord[]) || []);
      rq.onerror = () => rej(rq.error);
    });
    db.close();
    const rows = day ? all.filter((x) => x.day === day) : all;
    return rows.sort((a, b) => b.ts - a.ts);
  } catch {
    return [];
  }
}

export async function photoGet(id: string): Promise<PhotoRecord | undefined> {
  try {
    const db = await openMedia();
    const row = await new Promise<PhotoRecord | undefined>((res, rej) => {
      const rq = db.transaction('photos').objectStore('photos').get(id);
      rq.onsuccess = () => res(rq.result as PhotoRecord | undefined);
      rq.onerror = () => rej(rq.error);
    });
    db.close();
    return row;
  } catch {
    return undefined;
  }
}

export async function photoDel(id: string): Promise<void> {
  const db = await openMedia();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

const urlCache: Record<string, string> = {};

export function photoUrl(r: PhotoRecord): string {
  if (!urlCache[r.id]) urlCache[r.id] = URL.createObjectURL(r.blob);
  return urlCache[r.id];
}

export function clearPhotoUrls(): void {
  for (const k of Object.keys(urlCache)) {
    try {
      URL.revokeObjectURL(urlCache[k]);
    } catch {
      /* ignore */
    }
    delete urlCache[k];
  }
}

export function forgetPhotoUrl(id: string): void {
  if (urlCache[id]) {
    try {
      URL.revokeObjectURL(urlCache[id]);
    } catch {
      /* ignore */
    }
    delete urlCache[id];
  }
}

function processImage(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  return new Promise((res, rej) => {
    if (!file.type || file.type.indexOf('image/') !== 0) return rej(new Error('type'));
    if (file.size > 15 * 1024 * 1024) return rej(new Error('big'));
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 1280;
        let w = img.width;
        let h = img.height;
        const k = Math.min(1, MAX / Math.max(w, h));
        w = Math.max(1, Math.round(w * k));
        h = Math.max(1, Math.round(h * k));
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext('2d');
        if (!ctx) return rej(new Error('enc'));
        ctx.drawImage(img, 0, 0, w, h);
        cv.toBlob((b) => (b ? res({ blob: b, w, h }) : rej(new Error('enc'))), 'image/jpeg', 0.72);
      };
      img.onerror = () => rej(new Error('read'));
      img.src = String(fr.result);
    };
    fr.onerror = () => rej(new Error('read'));
    fr.readAsDataURL(file);
  });
}

export function handleFiles(input: HTMLInputElement, onDone: () => void): void {
  const ui = getUi();
  const d = ui.drawer && ui.drawer.type === 'day' ? ui.drawer.d : dayNow();
  const files = Array.from(input.files || []);
  input.value = '';
  if (!files.length) return;
  const cap = ui.photoCap.trim();
  let i = 0;
  const next = (): void => {
    if (i >= files.length) {
      ui.photoCap = '';
      commit();
      checkAch();
      sound('coin');
      toast(L('Фото сохранено', 'Photo saved'), 'success');
      onDone();
      return;
    }
    const f = files[i++];
    processImage(f)
      .then((r) =>
        photoPut({ id: uid(), day: dateStr(d), ts: Date.now(), w: r.w, h: r.h, size: r.blob.size, cap, blob: r.blob }).then(() => {
          const day = ensureDay(d);
          day.photos = (day.photos || 0) + 1;
          S().counters.photos++;
        })
      )
      .then(next)
      .catch((err: Error) => {
        toast(err.message === 'big' ? L('Файл больше 15 МБ', 'File over 15 MB') : L('Не удалось прочитать файл', 'Could not read the file'), 'error');
        next();
      });
  };
  next();
}

export async function removePhoto(id: string): Promise<void> {
  const row = await photoGet(id);
  if (!row) return;
  await photoDel(id);
  forgetPhotoUrl(id);
  const dd = parseDate(row.day);
  const day = ensureDay(dd === null ? dayNow() : dd);
  day.photos = Math.max(0, (day.photos || 0) - 1);
  S().counters.photos = Math.max(0, S().counters.photos - 1);
  commit();
  sound('tap');
  toast(L('Фото удалено', 'Photo deleted'), 'ice');
}
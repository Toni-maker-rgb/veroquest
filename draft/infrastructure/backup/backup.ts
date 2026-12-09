import type { Envelope } from '../../domain/types.ts';
import { openVault } from '../indexed-db/idb.ts';

export interface Snapshot { ts: number; env: Envelope }

const MAX_SNAPSHOTS = 4;

export async function backupPut(env: Envelope): Promise<void> {
  try {
    const db = await openVault();
    const clone = JSON.parse(JSON.stringify(env)) as Envelope;
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      st.put({ ts: Date.now(), env: clone } satisfies Snapshot);
      const ks = st.getAllKeys();
      ks.onsuccess = () => {
        const keys = (ks.result as number[]).sort((a, b) => a - b);
        while (keys.length > MAX_SNAPSHOTS) st.delete(keys.shift() as number);
      };
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch {
    /* vault unavailable — app keeps working */
  }
}

export async function backupAll(): Promise<Snapshot[]> {
  try {
    const db = await openVault();
    const rows = await new Promise<Snapshot[]>((res, rej) => {
      const rq = db.transaction('snapshots').objectStore('snapshots').getAll();
      rq.onsuccess = () => res((rq.result as Snapshot[]) || []);
      rq.onerror = () => rej(rq.error);
    });
    db.close();
    return rows.sort((a, b) => b.ts - a.ts);
  } catch {
    return [];
  }
}

export async function backupGet(ts: number): Promise<Snapshot | undefined> {
  const all = await backupAll();
  return all.find((x) => x.ts === ts);
}
import type { AppState, Envelope, Goal, Habit, SeriesPoint, FeedItem, CategoryId } from '../../domain/types.ts';
import { CATS, SCHEMA } from '../../domain/catalog.ts';
import { makeEnvelope, verifyEnv } from '../storage/storage.ts';
import { b64enc, b64dec, subtleCrypto, randomBytes } from '../../security/validation/validation.ts';
import { sanitizeState, safeAssign } from '../../security/validation/sanitize.ts';

async function pipeBytes(bytes: Uint8Array, stream: ReadableWritablePair<Uint8Array, Uint8Array>): Promise<Uint8Array> {
  const buf = await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(buf);
}

async function deriveAesKey(pass: string, salt: Uint8Array): Promise<CryptoKey> {
  const sub = subtleCrypto();
  if (!sub) throw new Error('no subtle');
  const km = await sub.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return sub.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 120000, hash: 'SHA-256' },
    km,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function makeSyncCode(state: AppState, pass: string): Promise<string> {
  const env = await makeEnvelope(state);
  let bytes: Uint8Array = new TextEncoder().encode(JSON.stringify(env));
  let gz = 'R';
  const CS = (globalThis as unknown as { CompressionStream?: new (f: string) => ReadableWritablePair<Uint8Array, Uint8Array> }).CompressionStream;
  if (CS) {
    try {
      bytes = await pipeBytes(bytes, new CS('gzip'));
      gz = 'G';
    } catch {
      /* keep raw */
    }
  }
  let flag = 'P';
  const sub = subtleCrypto();
  if (pass && pass.length >= 6 && sub) {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const key = await deriveAesKey(pass, salt);
    const ct = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, bytes as BufferSource));
    const packed = new Uint8Array(28 + ct.length);
    packed.set(salt);
    packed.set(iv, 16);
    packed.set(ct, 28);
    bytes = packed;
    flag = 'E';
  }
  return 'VQ4.' + flag + gz + '.' + b64enc(bytes);
}

export async function parseSyncCode(code: string, pass: string): Promise<Envelope> {
  const m = String(code).trim().match(/^VQ4\.([EP])([GR])\.([\s\S]+)$/);
  if (!m) throw new Error('bad');
  let bytes: Uint8Array = b64dec(m[3].replace(/\s+/g, ''));
  const sub = subtleCrypto();
  if (m[1] === 'E') {
    if (!sub) throw new Error('bad');
    if (!pass) throw new Error('pass');
    try {
      const salt = bytes.subarray(0, 16);
      const iv = bytes.subarray(16, 28);
      const ct = bytes.subarray(28);
      const key = await deriveAesKey(pass, salt);
      bytes = new Uint8Array(await sub.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, ct as BufferSource));
    } catch {
      throw new Error('pass');
    }
  }
  if (m[2] === 'G') {
    const DS = (globalThis as unknown as { DecompressionStream?: new (f: string) => ReadableWritablePair<Uint8Array, Uint8Array> }).DecompressionStream;
    if (!DS) throw new Error('bad');
    bytes = await pipeBytes(bytes, new DS('gzip'));
  }
  const env = JSON.parse(new TextDecoder().decode(bytes)) as Envelope;
  if (!(await verifyEnv(env))) throw new Error('bad');
  return env;
}

export interface MergeReport { goals: number; notes: number; habits: number; days: number; xp: number }

export function mergeState(local: AppState, remote: AppState): { merged: AppState; rep: MergeReport } {
  const m = JSON.parse(JSON.stringify(local)) as AppState;
  const r = sanitizeState(remote) as AppState;
  const rep: MergeReport = { goals: 0, notes: 0, habits: 0, days: 0, xp: 0 };
  const newerR = ((r.meta && r.meta.updatedAt) || 0) > ((local.meta && local.meta.updatedAt) || 0);

  if ((r.xp || 0) > m.xp) {
    rep.xp = r.xp - m.xp;
    m.xp = r.xp;
  }
  m.coins = Math.max(m.coins, r.coins || 0);
  m.freezes = Math.max(m.freezes, r.freezes || 0);
  m.shields = Math.max(m.shields, r.shields || 0);
  m.boostUntil = Math.max(m.boostUntil || 0, r.boostUntil || 0);
  if (((r.streak || ({} as AppState['streak'])).lastDay || 0) > (m.streak.lastDay || 0)) m.streak.n = r.streak.n || 0;
  m.streak.lastDay = Math.max(m.streak.lastDay || 0, (r.streak || ({} as AppState['streak'])).lastDay || 0);
  m.streak.best = Math.max(m.streak.best || 0, (r.streak || ({} as AppState['streak'])).best || 0);

  for (const k of Object.keys(m.counters) as Array<keyof AppState['counters']>) {
    const a = m.counters[k];
    const b = r.counters ? r.counters[k] : undefined;
    if (typeof a === 'boolean') (m.counters[k] as boolean) = a || !!b;
    else (m.counters[k] as number) = Math.max((a as number) || 0, (b as number) || 0);
  }

  for (const c of CATS) {
    const a = m.cats[c];
    const b = r.cats && r.cats[c];
    if (!b) continue;
    a.done = Math.max(a.done || 0, b.done || 0);
    if ((b.lastDay || 0) > (a.lastDay || 0)) {
      a.lastDay = b.lastDay;
      a.streak = b.streak;
      a.cp = b.cp;
    }
  }

  for (const id of Object.keys(m.tasks)) {
    const b = r.tasks && r.tasks[id];
    if (!b) continue;
    m.tasks[id].lastDay = Math.max(m.tasks[id].lastDay || 0, b.lastDay || 0);
    m.tasks[id].total = Math.max(m.tasks[id].total || 0, b.total || 0);
  }

  for (const k of Object.keys(r.days || {})) {
    const rd = r.days[k];
    const ld = m.days[k];
    if (!ld) {
      m.days[k] = JSON.parse(JSON.stringify(rd));
      rep.days++;
      rep.notes += (rd.notes || []).length;
      continue;
    }
    ld.done = Math.max(ld.done || 0, rd.done || 0);
    ld.xp = Math.max(ld.xp || 0, rd.xp || 0);
    ld.photos = Math.max(ld.photos || 0, rd.photos || 0);
    ld.crash = ld.done > 0 ? false : !!(ld.crash || rd.crash);
    if (ld.mood == null && rd.mood != null) ld.mood = rd.mood;
    ld.ts = Math.max(ld.ts || 0, rd.ts || 0);
    if (!ld.notes) ld.notes = [];
    if (!ld.log) ld.log = [];
    const ids = new Set(ld.notes.map((n) => n.id));
    for (const n of rd.notes || []) {
      if (!ids.has(n.id)) {
        ld.notes.push(n);
        rep.notes++;
      }
    }
    ld.notes.sort((a, b) => b.ts - a.ts);
    const lk = new Set(ld.log.map((l) => l.n + '|' + l.x));
    for (const l of rd.log || []) if (!lk.has(l.n + '|' + l.x)) ld.log.push(l);
    ld.log = ld.log.slice(0, 40);
  }

  const gmap: Record<string, Goal> = {};
  for (const g of m.goals) gmap[g.id] = g;
  for (const g of r.goals || []) {
    const l = gmap[g.id];
    if (!l) {
      m.goals.push(JSON.parse(JSON.stringify(g)));
      rep.goals++;
      continue;
    }
    const lt = l.updatedAt || 0;
    const rt = g.updatedAt || 0;
    if (g.status === 'done' && l.status !== 'done') Object.assign(l, JSON.parse(JSON.stringify(g)));
    else if (rt > lt) {
      const keepDone = l.status === 'done';
      Object.assign(l, JSON.parse(JSON.stringify(g)));
      if (keepDone) {
        l.status = 'done';
        l.progress = l.target;
      }
    }
    if (l.status === 'active') l.progress = Math.min(l.target, Math.max(l.progress || 0, g.progress || 0));
  }

  const hmap: Record<string, Habit> = {};
  for (const h of m.habits) hmap[h.id] = h;
  for (const h of r.habits || []) {
    const l = hmap[h.id];
    if (!l) {
      m.habits.push(JSON.parse(JSON.stringify(h)));
      rep.habits++;
    } else safeAssign(l.history, h.history || {});
  }

  for (const k of Object.keys(r.ach || {})) {
    if (!m.ach[k]) m.ach[k] = r.ach[k];
    else m.ach[k] = Math.min(m.ach[k], r.ach[k]);
  }

  const ra = r.asset || ({} as AppState['asset']);
  const la = m.asset;
  const pick = newerR ? ra : la;
  m.asset = JSON.parse(JSON.stringify(pick)) as AppState['asset'];
  m.asset.peak = Math.max(la.peak || 1000, ra.peak || 1000);
  m.asset.started = !!(la.started || ra.started);
  m.asset.crashedEver = !!(la.crashedEver || ra.crashedEver);
  const smap: Record<number, SeriesPoint> = {};
  for (const e of la.series || []) smap[e.d] = e;
  for (const e of ra.series || []) if (!smap[e.d] || newerR) smap[e.d] = e;
  m.asset.series = Object.values(smap).sort((a, b) => a.d - b.d).slice(-760);
  const fseen = new Set<string>();
  m.asset.feed = [...(la.feed || []), ...(ra.feed || [])]
    .filter((f: FeedItem) => {
      const k = f.ts + '|' + f.kind + '|' + f.label;
      if (fseen.has(k)) return false;
      fseen.add(k);
      return true;
    })
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 80);
  m.asset.lastProcessed = Math.max(la.lastProcessed || 0, ra.lastProcessed || 0);

  m.meta.devices = Object.assign({}, m.meta.devices || {});
  for (const [id, d] of Object.entries((r.meta && r.meta.devices) || {})) {
    const cur = m.meta.devices[id];
    if (!cur || (d.lastSeen || 0) > (cur.lastSeen || 0)) m.meta.devices[id] = d;
  }
  if (r.meta && r.meta.deviceId) m.meta.devices[r.meta.deviceId] = { name: r.meta.deviceName || 'Device', lastSeen: r.meta.updatedAt || Date.now() };
  if (!m.pro && r.pro) m.pro = JSON.parse(JSON.stringify(r.pro));

  const tomb: Record<string, number> = {};
  for (const [id, ts] of Object.entries(local.deleted || {})) tomb[id] = Math.max(tomb[id] || 0, ts || 0);
  for (const [id, ts] of Object.entries(r.deleted || {})) tomb[id] = Math.max(tomb[id] || 0, ts || 0);
  for (const g of m.goals) if (tomb[g.id] && (g.updatedAt || 0) > tomb[g.id]) delete tomb[g.id];
  for (const h of m.habits) if (tomb[h.id] && (h.updatedAt || 0) > tomb[h.id]) delete tomb[h.id];
  m.goals = m.goals.filter((g) => !tomb[g.id] || (g.updatedAt || 0) > tomb[g.id]);
  m.habits = m.habits.filter((h) => !tomb[h.id] || (h.updatedAt || 0) > tomb[h.id]);
  for (const k of Object.keys(m.days)) {
    const day = m.days[k];
    if (day.notes) day.notes = day.notes.filter((n) => !tomb[n.id] || (n.ts || 0) > tomb[n.id]);
  }
  const tkeys = Object.keys(tomb);
  for (const k of tkeys.slice(5000)) delete tomb[k];
  m.deleted = tomb;

  m.meta.lastSync = Date.now();
  m.v = SCHEMA;
  return { merged: m, rep };
}

export function catList(): CategoryId[] {
  return CATS.slice();
}
import type { AppState } from '../../domain/types.ts';
import { CATS } from '../../domain/catalog.ts';

type Rec = Record<string, unknown>;
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
const GOAL_CATS = new Set<string>([...CATS, 'life']);
const FEED_KINDS = new Set(['up', 'crash', 'fail', 'break', 'goal', 'focus', 'tamper']);

export function stripDangerous<T>(value: T, depth = 0): T {
  if (value === null || typeof value !== 'object' || depth > 14) return value;
  if (Array.isArray(value)) {
    for (const item of value) stripDangerous(item, depth + 1);
    return value;
  }
  const o = value as Rec;
  for (const k of Object.keys(o)) {
    if (BAD.has(k)) { delete o[k]; continue; }
    stripDangerous(o[k], depth + 1);
  }
  return value;
}

export function safeAssign(target: Rec, src: Rec | null | undefined): void {
  if (!src || typeof src !== 'object') return;
  for (const k of Object.keys(src)) {
    if (BAD.has(k)) continue;
    target[k] = src[k];
  }
}

const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min: number, max: number, fb: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
};
const int = (v: unknown, min: number, max: number, fb: number): number => Math.round(num(v, min, max, fb));
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const bool = (v: unknown): boolean => v === true;

function capArr<T>(a: T[], max: number): T[] {
  if (a.length > max) a.length = max;
  return a;
}

/* In-place repair: чистые данные не меняются ни на байт (важно для подписи конверта) */
export function sanitizeState(raw: unknown): Partial<AppState> {
  if (!isObj(raw)) return {};
  const s = stripDangerous(raw);

  if (s.lang !== undefined) s.lang = s.lang === 'en' ? 'en' : 'ru';
  if (s.name !== undefined) s.name = str(s.name, 40) || 'Герой';
  if (s.level !== undefined) s.level = int(s.level, 1, 999, 1);
  if (s.xp !== undefined) s.xp = int(s.xp, 0, 1e9, 0);
  if (s.coins !== undefined) s.coins = int(s.coins, 0, 1e9, 0);
  for (const k of ['onboarded', 'demo', 'sound']) if (s[k] !== undefined) s[k] = bool(s[k]);
  for (const k of ['freezes', 'shields']) if (s[k] !== undefined) s[k] = int(s[k], 0, 99, 0);
  for (const k of ['boostUntil', 'freezeUsedDay', 'mirrorDismissedDay', 'lastLogin', 'created', 'loginStreak', 'v'])
    if (s[k] !== undefined) s[k] = int(s[k], 0, 1e12, 0);

  if (s.cats !== undefined) {
    if (!isObj(s.cats)) delete s.cats;
    else for (const k of Object.keys(s.cats)) {
      if (!CATS.includes(k as never) || !isObj(s.cats[k])) { delete s.cats[k]; continue; }
      const c = s.cats[k] as Rec;
      c.cp = int(c.cp, 0, 9, 0); c.done = int(c.done, 0, 1e9, 0);
      c.streak = int(c.streak, 0, 1e6, 0); c.lastDay = int(c.lastDay, 0, 1e7, 0);
    }
  }

  if (s.tasks !== undefined) {
    if (!isObj(s.tasks)) delete s.tasks;
    else {
      const keys = Object.keys(s.tasks);
      for (const k of keys.slice(2000)) delete s.tasks[k];
      for (const k of keys.slice(0, 2000)) {
        if (k.length > 64 || !isObj(s.tasks[k])) { delete s.tasks[k]; continue; }
        const t = s.tasks[k] as Rec;
        t.lastDay = int(t.lastDay, 0, 1e7, 0); t.total = int(t.total, 0, 1e9, 0);
      }
    }
  }

  if (s.days !== undefined) {
    if (!isObj(s.days)) delete s.days;
    else {
      const keys = Object.keys(s.days);
      for (const k of keys.slice(5000)) delete s.days[k];
      for (const k of keys.slice(0, 5000)) {
        if (!/^\d{1,6}$/.test(k) || !isObj(s.days[k])) { delete s.days[k]; continue; }
        const d = s.days[k] as Rec;
        d.done = int(d.done, 0, 1e6, 0); d.xp = int(d.xp, 0, 1e9, 0);
        d.missed = int(d.missed, 0, 1e6, 0); d.photos = int(d.photos, 0, 1e6, 0);
        d.crash = bool(d.crash); d.ts = num(d.ts, 0, 1e13, Date.now());
        d.mood = d.mood === null || d.mood === undefined ? null : int(d.mood, 0, 4, 0);
        d.notes = Array.isArray(d.notes)
          ? capArr(d.notes.filter(isObj).map((n) => ({ id: str(n.id, 40), text: str(n.text, 2000), ts: num(n.ts, 0, 1e13, 0) })), 500)
          : [];
        d.log = Array.isArray(d.log)
          ? capArr(d.log.filter(isObj).map((l) => ({ n: str(l.n, 200), c: str(l.c, 20), x: int(l.x, 0, 1e6, 0) })), 40)
          : [];
      }
    }
  }

  if (s.goals !== undefined) {
    if (!Array.isArray(s.goals)) delete s.goals;
    else s.goals = capArr(s.goals.filter((g): g is Rec => isObj(g) && !!g.id && !!g.title).map((g) => {
      const target = num(g.target, 1, 1e9, 1);
      return {
        id: str(g.id, 40), title: str(g.title, 120),
        cat: GOAL_CATS.has(String(g.cat)) ? g.cat : 'life',
        target, unit: str(g.unit, 12) || 'раз',
        progress: num(g.progress, 0, target, 0),
        created: int(g.created, 0, 1e7, 0), deadline: int(g.deadline, 0, 1e7, 0),
        status: g.status === 'done' ? 'done' : 'active',
        linked: bool(g.linked), doneAt: num(g.doneAt, 0, 1e13, 0), updatedAt: num(g.updatedAt, 0, 1e13, 0)
      };
    }), 1000);
  }

  if (s.habits !== undefined) {
    if (!Array.isArray(s.habits)) delete s.habits;
    else s.habits = capArr(s.habits.filter((h): h is Rec => isObj(h) && !!h.id && !!h.name).map((h) => {
      const history: Record<string, boolean> = {};
      if (isObj(h.history)) {
        const keys = Object.keys(h.history).slice(0, 4000);
        for (const k of keys) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && h.history[k] === true) history[k] = true;
      }
      return { id: str(h.id, 40), emoji: str(h.emoji, 8) || '🎯', name: str(h.name, 60), history };
    }), 200);
  }

  if (s.asset !== undefined) {
    if (!isObj(s.asset)) delete s.asset;
    else {
      const a = s.asset;
      a.value = int(a.value, 100, 1e9, 1000);
      a.peak = Math.max(a.value as number, int(a.peak, 100, 1e9, 1000));
      a.started = bool(a.started); a.crashedEver = bool(a.crashedEver);
      a.lastProcessed = int(a.lastProcessed, 0, 1e7, 0);
      a.series = Array.isArray(a.series)
        ? capArr(a.series.filter(isObj).map((p) => ({ d: int(p.d, 0, 1e7, 0), v: int(p.v, 0, 1e9, 1000) })), 760)
        : [];
      a.feed = Array.isArray(a.feed)
        ? capArr(a.feed.filter(isObj).map((f) => ({
            ts: num(f.ts, 0, 1e13, 0), d: int(f.d, 0, 1e7, 0),
            kind: FEED_KINDS.has(String(f.kind)) ? f.kind : 'up',
            label: str(f.label, 200), points: int(f.points, 0, 1e6, 0), pct: num(f.pct, 0, 100, 0)
          })), 80)
        : [];
    }
  }

  if (s.counters !== undefined) {
    if (!isObj(s.counters)) delete s.counters;
    else {
      const c = s.counters;
      for (const k of ['challenges', 'fast', 'quests', 'goalsDone', 'focus', 'focusMin', 'syncs', 'photos', 'legacyTasks'])
        if (c[k] !== undefined) c[k] = int(c[k], 0, 1e9, 0);
      for (const k of ['freezeUsed', 'comeback']) if (c[k] !== undefined) c[k] = bool(c[k]);
    }
  }

  if (s.streak !== undefined) {
    if (!isObj(s.streak)) delete s.streak;
    else {
      s.streak.n = int(s.streak.n, 0, 1e6, 0);
      s.streak.best = int(s.streak.best, 0, 1e6, 0);
      s.streak.lastDay = int(s.streak.lastDay, 0, 1e7, 0);
    }
  }

  if (s.prefs !== undefined) {
    if (!isObj(s.prefs)) delete s.prefs;
    else {
      const p = s.prefs;
      p.range = [14, 30, 90].includes(Number(p.range)) ? Number(p.range) : 30;
      p.gFilter = ['all', 'active', 'done', 'overdue'].includes(String(p.gFilter)) ? p.gFilter : 'all';
      p.gSort = ['manual', 'deadline', 'progress', 'new'].includes(String(p.gSort)) ? p.gSort : 'manual';
      p.theme = p.theme === 'oled' ? 'oled' : 'default';
      p.goalsTab = p.goalsTab === 'habits' ? 'habits' : 'goals';
    }
  }

  if (s.meta !== undefined) {
    if (!isObj(s.meta)) delete s.meta;
    else {
      const m = s.meta;
      m.deviceId = str(m.deviceId, 64); m.deviceName = str(m.deviceName, 40);
      m.updatedAt = num(m.updatedAt, 0, 1e13, 0); m.lastSync = num(m.lastSync, 0, 1e13, 0);
      m.appVersion = str(m.appVersion, 20);
      if (isObj(m.devices)) {
        const keys = Object.keys(m.devices);
        for (const k of keys.slice(50)) delete m.devices[k];
        for (const k of keys.slice(0, 50)) {
          if (k.length > 64 || !isObj(m.devices[k])) { delete m.devices[k]; continue; }
          const d = m.devices[k] as Rec;
          d.name = str(d.name, 40); d.lastSeen = num(d.lastSeen, 0, 1e13, 0);
        }
      } else m.devices = {};
    }
  }

  if (s.security !== undefined) {
    if (!isObj(s.security)) delete s.security;
    else {
      s.security.tampered = bool(s.security.tampered);
      s.security.pinEver = bool(s.security.pinEver);
      s.security.incidents = Array.isArray(s.security.incidents)
        ? capArr(s.security.incidents.filter(isObj).map((i) => ({ ts: num(i.ts, 0, 1e13, 0), kind: i.kind === 'code' ? 'code' : 'tamper' })), 50)
        : [];
    }
  }

  if (s.deleted !== undefined) {
    if (!isObj(s.deleted)) delete s.deleted;
    else {
      const keys = Object.keys(s.deleted);
      for (const k of keys.slice(5000)) delete s.deleted[k];
      for (const k of keys.slice(0, 5000)) {
        if (k.length > 64) { delete s.deleted[k]; continue; }
        s.deleted[k] = num(s.deleted[k], 0, 1e13, 0);
      }
    }
  }

  if (s.pro !== undefined && s.pro !== null) {
    if (!isObj(s.pro) || !s.pro.id) delete s.pro;
    else {
      s.pro.id = str(s.pro.id, 64); s.pro.sku = str(s.pro.sku, 32);
      s.pro.name = str(s.pro.name, 60); s.pro.issued = num(s.pro.issued, 0, 1e13, 0);
    }
  }

  if (s.pomo !== undefined) {
    if (!isObj(s.pomo)) delete s.pomo;
    else {
      const p = s.pomo;
      p.mode = ['focus', 'break', 'long'].includes(String(p.mode)) ? p.mode : 'focus';
      p.dur = int(p.dur, 60, 86400, 1500); p.left = int(p.left, 0, 86400, 1500);
      p.running = bool(p.running); p.endAt = num(p.endAt, 0, 1e13, 0);
    }
  }

  if (s.ach !== undefined) {
    if (!isObj(s.ach)) delete s.ach;
    else {
      const keys = Object.keys(s.ach);
      for (const k of keys.slice(200)) delete s.ach[k];
      for (const k of keys.slice(0, 200)) s.ach[k] = num(s.ach[k], 0, 1e13, 0);
    }
  }

  return s as Partial<AppState>;
}
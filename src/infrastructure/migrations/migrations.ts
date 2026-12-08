import type { AppState, CategoryId } from '../../domain/types.ts';
import { CATS, SCHEMA } from '../../domain/catalog.ts';
import { dayNow, parseDate } from '../../domain/time.ts';
import { uid } from '../../security/validation/validation.ts';
import { xpReq } from '../../domain/progression/progression.ts';
import { sanitizeState, stripDangerous } from '../../security/validation/sanitize.ts';

export function freshState(deviceName: string): AppState {
  const s: AppState = {
    v: SCHEMA,
    lang: 'ru',
    name: 'Герой',
    level: 1,
    xp: 0,
    coins: 0,
    onboarded: false,
    demo: false,
    sound: true,
    cats: {} as AppState['cats'],
    tasks: {},
    active: {},
    cooldown: {},
    reroll: {},
    combo: { day: 0, n: 0 },
    quest: null,
    event: null,
    streak: { n: 0, best: 0, lastDay: 0 },
    freezes: 0,
    shields: 0,
    freezeUsedDay: 0,
    boostUntil: 0,
    ach: {},
    goals: [],
    habits: [],
    days: {},
    asset: { value: 1000, peak: 1000, started: false, crashedEver: false, lastProcessed: 0, series: [], feed: [] },
    counters: { challenges: 0, fast: 0, quests: 0, goalsDone: 0, focus: 0, focusMin: 0, freezeUsed: false, comeback: false, syncs: 0, photos: 0, legacyTasks: 0 },
    prefs: { range: 30, gFilter: 'all', gSort: 'manual', theme: 'default', goalsTab: 'goals' },
    pomo: { mode: 'focus', dur: 1500, left: 1500, running: false, endAt: 0 },
    pro: null,
    meta: { deviceId: uid(), deviceName, updatedAt: 0, appVersion: '4.0.0', lastSync: 0, devices: {} },
    security: { tampered: false, pinEver: false, incidents: [] },
    reminder: { time: '19:00', lastDay: 0 },
        mirrorDismissedDay: 0,
    deleted: {},
    lastLogin: 0,
    loginStreak: 0,
    created: dayNow()
  };
  for (const c of CATS) s.cats[c] = { cp: 0, done: 0, streak: 0, lastDay: 0 };
  s.asset.lastProcessed = s.created - 1;
  s.meta.devices[s.meta.deviceId] = { name: deviceName, lastSeen: Date.now() };
  return s;
}

export function hydrate(saved: Partial<AppState>, deviceName: string): AppState {
  saved = sanitizeState(saved);
  const f = freshState(deviceName);
  for (const k of Object.keys(f) as Array<keyof AppState>) {
    const v = saved[k];
    if (v !== undefined) (f[k] as unknown) = v;
  }
  for (const c of CATS) {
    const src = saved.cats && saved.cats[c];
    if (src) Object.assign(f.cats[c], src);
  }
  if (saved.tasks) {
    for (const id of Object.keys(saved.tasks)) f.tasks[id] = Object.assign({ lastDay: 0, total: 0 }, saved.tasks[id]);
  }
  if (saved.counters) Object.assign(f.counters, saved.counters);
  if (saved.prefs) Object.assign(f.prefs, saved.prefs);
  if (saved.asset) Object.assign(f.asset, saved.asset);
  if (saved.reminder) Object.assign(f.reminder, saved.reminder);
  if (saved.meta) Object.assign(f.meta, saved.meta);
  if (saved.security) Object.assign(f.security, saved.security);
  if (!f.meta.devices) f.meta.devices = {};
  if (!f.active) f.active = {};
  if (!f.cooldown) f.cooldown = {};
  if (!f.reroll) f.reroll = {};
  if (!Array.isArray(f.goals)) f.goals = [];
  if (!Array.isArray(f.habits)) f.habits = [];
  if (!f.days) f.days = {};
  if (!f.deleted || typeof f.deleted !== 'object' || Array.isArray(f.deleted)) f.deleted = {};
  if (!Array.isArray(f.asset.series)) f.asset.series = [];
  if (!Array.isArray(f.asset.feed)) f.asset.feed = [];
  if (!f.meta.deviceId) f.meta.deviceId = uid();
  f.v = SCHEMA;
  return f;
}

interface V1Shape {
  lang?: string;
  playerName?: string;
  playerXP?: number;
  playerBalance?: number;
  onboardingComplete?: boolean;
  soundEnabled?: boolean;
  globalStreak?: number;
  globalStreakBest?: number;
  lastGlobalActivityDay?: number;
  streakFreezes?: number;
  streakShields?: number;
  _challengesCompleted?: number;
  pomodoroSessions?: number;
  pomodoroMinutes?: number;
  _freezeUsed?: boolean;
  tasks?: Record<string, { total?: number; lastDay?: number }>;
  categories?: Record<string, { stat?: number; streak?: number; lastDay?: number; cp?: number }>;
  habits?: Array<{ id?: string; name?: string; emoji?: string; history?: Record<string, boolean> }>;
  journal?: Array<{ id?: string; date?: string; text?: string; mood?: number }>;
  achievements?: Record<string, { at?: number }>;
  lastLoginDay?: number;
  loginStreak?: number;
}

export function migrateV1(p: V1Shape, deviceName: string): AppState {
  p = stripDangerous(p);
  const s = freshState(deviceName);
  s.lang = p.lang === 'en' ? 'en' : 'ru';
  s.name = p.playerName || s.name;
  s.xp = p.playerXP || 0;
  s.coins = p.playerBalance || 0;
  s.onboarded = !!p.onboardingComplete;
  s.sound = p.soundEnabled !== false;
  s.streak = { n: p.globalStreak || 0, best: p.globalStreakBest || 0, lastDay: p.lastGlobalActivityDay || 0 };
  s.freezes = p.streakFreezes || 0;
  s.shields = p.streakShields || 0;
  s.counters.challenges = p._challengesCompleted || 0;
  s.counters.focus = p.pomodoroSessions || 0;
  s.counters.focusMin = p.pomodoroMinutes || 0;
  s.counters.freezeUsed = !!p._freezeUsed;
  let legacy = 0;
  if (p.tasks) for (const x of Object.values(p.tasks)) legacy += x.total || 0;
  s.counters.legacyTasks = legacy;
  if (p.categories) {
    for (const c of CATS) {
      const o = p.categories[c];
      if (o) s.cats[c] = { done: o.stat || 0, streak: o.streak || 0, lastDay: o.lastDay || 0, cp: o.cp || 0 };
    }
  }
  if (Array.isArray(p.habits)) {
    s.habits = p.habits
      .filter((h) => h && h.name)
      .map((h) => ({ id: h.id || uid(), name: h.name as string, emoji: h.emoji || '🎯', history: h.history || {} }));
  }
  if (Array.isArray(p.journal)) {
    for (const j of p.journal) {
      const d = parseDate(j.date || '');
      if (d === null) continue;
      const key = String(d);
      if (!s.days[key]) {
        s.days[key] = { done: 0, xp: 0, missed: 0, crash: false, mood: null, notes: [], log: [], photos: 0, ts: Date.parse(j.date || '') || Date.now() };
      }
      s.days[key].notes.push({ id: j.id || uid(), text: j.text || '', ts: Date.parse(j.date || '') || Date.now() });
      if (typeof j.mood === 'number') s.days[key].mood = j.mood;
    }
  }
  if (p.achievements) {
    for (const k of Object.keys(p.achievements)) {
      const a = p.achievements[k];
      if (a && a.at) s.ach[k] = a.at;
    }
  }
  s.lastLogin = p.lastLoginDay || 0;
  s.loginStreak = p.loginStreak || 0;
  s.asset.started = s.xp > 0;
  while (s.xp >= xpReq(s.level + 1)) s.level++;
  return hydrate(s, deviceName);
}

export function migrateV2(p: Partial<AppState>, deviceName: string): AppState {
  return hydrate(p, deviceName);
}

export function migrateV3(p: Partial<AppState>, deviceName: string): AppState {
  const s = hydrate(p, deviceName);
  const old = p as unknown as { streak?: { lastDay?: number }; counters?: { goalsDone?: number } };
  if (old.streak && typeof old.streak.lastDay === 'number') s.streak.lastDay = old.streak.lastDay;
  s.v = SCHEMA;
  return s;
}

export function guessDevice(): string {
  const nav = (globalThis as unknown as { navigator?: { userAgent?: string } }).navigator;
  const ua = (nav && nav.userAgent) || '';
  const mob = /Android|iPhone|iPad|Mobile/i.test(ua);
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac/i.test(ua)
      ? 'macOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /iPhone|iPad/i.test(ua)
          ? 'iOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Browser';
  return (mob ? '📱 ' : '💻 ') + os;
}

export function catIds(): CategoryId[] {
  return CATS.slice();
}
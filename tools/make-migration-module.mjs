import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/infrastructure/migrations/legacy-types.ts': `export interface LegacyHabit {
  id?: string;
  name?: string;
  emoji?: string;
  history?: Record<string, boolean>;
}

export interface LegacyGoal {
  id?: string;
  cat?: string;
  title?: string;
  target?: number;
  unit?: string;
  progress?: number;
  created?: number;
  deadline?: number;
  status?: 'active' | 'done';
  linked?: boolean;
  doneAt?: number;
  updatedAt?: number;
}

export interface LegacyDayNote {
  id?: string;
  text?: string;
  ts?: number;
}

export interface LegacyDay {
  done?: number;
  xp?: number;
  missed?: number;
  crash?: boolean;
  mood?: number | null;
  notes?: LegacyDayNote[];
  log?: string[];
  photos?: number;
  ts?: number;
}

export interface LegacyAchievements {
  [code: string]: number | { at?: number };
}

export interface LegacyMeta {
  deviceId?: string;
  deviceName?: string;
  updatedAt?: number;
  appVersion?: string;
  lastSync?: number;
  devices?: Record<string, { name?: string; lastSeen?: number }>;
}

export interface LegacyPrefs {
  range?: number;
  gFilter?: string;
  gSort?: string;
  theme?: string;
  goalsTab?: string;
}

export interface LegacyAppState {
  v?: number;
  lang?: string;
  name?: string;
  level?: number;
  xp?: number;
  coins?: number;
  onboarded?: boolean;
  demo?: boolean;
  sound?: boolean;
  cats?: Record<string, unknown>;
  tasks?: Record<string, unknown>;
  goals?: LegacyGoal[];
  habits?: LegacyHabit[];
  days?: Record<string, LegacyDay>;
  ach?: LegacyAchievements;
  meta?: LegacyMeta;
  prefs?: LegacyPrefs;
  created?: number;
  lastLogin?: number;
  loginStreak?: number;
  [key: string]: unknown;
}
`,

  'src/infrastructure/migrations/mapper.ts': `import type { Profile } from '../../domain/profile/types';
import type { Goal, GoalCategory } from '../../domain/goal/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Task } from '../../domain/task/types';
import type { UserAchievement } from '../../domain/achievement/types';
import type { JournalEntry } from '../../domain/journal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { LegacyAppState, LegacyGoal } from './legacy-types';
import { ACHIEVEMENTS } from '../../domain/achievement/achievement';

const VALID_GOAL_CATS: GoalCategory[] = ['training', 'finance', 'reading', 'health', 'study', 'life'];

export function dayToDate(day: number): string {
  if (!Number.isFinite(day)) return '1970-01-01';
  const ms = day * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function msToIso(ms: number | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '1970-01-01T00:00:00.000Z';
  return new Date(ms).toISOString();
}

export function makeProfileId(state: LegacyAppState, fallback: string): string {
  return state.meta?.deviceId || fallback;
}

export function mapLegacyToProfile(state: LegacyAppState, profileId: string, nowISO: string): Profile {
  const lang = state.lang === 'en' ? 'en' : 'ru';
  const theme = state.prefs?.theme === 'oled' ? 'oled' : state.prefs?.theme === 'light' ? 'light' : 'dark';
  const created = state.created ? msToIso(state.created * 86400000) : nowISO;
  const updated = state.meta?.updatedAt ? msToIso(state.meta.updatedAt) : nowISO;
  return {
    id: profileId,
    name: state.name && state.name.trim() ? state.name.trim() : 'Герой',
    createdAt: created,
    updatedAt: updated,
    isDemo: !!state.demo,
    settings: { language: lang, theme, weekStartsOn: 1, timezone: 'UTC' }
  };
}

function isGoalCat(c: string | undefined): c is GoalCategory {
  return !!c && VALID_GOAL_CATS.includes(c as GoalCategory);
}

export function mapLegacyToGoals(state: LegacyAppState, profileId: string, nowISO: string): Goal[] {
  const src = state.goals;
  if (!Array.isArray(src)) return [];
  return src
    .filter((g): g is LegacyGoal => !!g && (typeof g.target === 'number' || !!g.cat))
    .map((g, i) => {
      const id = g.id || profileId + ':g' + i;
      const cat: GoalCategory = isGoalCat(g.cat) ? g.cat : 'life';
      return {
        id,
        title: g.title && g.title.trim() ? g.title.trim() : 'Цель ' + (i + 1),
        cat,
        target: Number.isFinite(g.target) && (g.target as number) >= 1 ? (g.target as number) : 1,
        unit: g.unit || '',
        progress: Number.isFinite(g.progress) ? (g.progress as number) : 0,
        created: g.created || 0,
        deadline: g.deadline || 0,
        status: g.status === 'done' ? 'done' : 'active',
        linked: !!g.linked,
        doneAt: g.doneAt || 0,
        updatedAt: g.updatedAt || 0
      };
    });
}

export function mapLegacyToHabits(
  state: LegacyAppState, profileId: string, nowISO: string
): { habits: Habit[]; logs: HabitLog[] } {
  const src = state.habits;
  if (!Array.isArray(src)) return { habits: [], logs: [] };
  const habits: Habit[] = [];
  const logs: HabitLog[] = [];
  let logCounter = 0;
  for (let i = 0; i < src.length; i++) {
    const h = src[i];
    if (!h || !h.name) continue;
    const id = h.id || profileId + ':h' + i;
    habits.push({
      id,
      profileId,
      title: h.name.trim(),
      description: h.emoji,
      frequency: { kind: 'daily' },
      createdAt: nowISO,
      pauses: [],
      targetPerDay: 1
    });
    if (h.history && typeof h.history === 'object') {
      for (const key of Object.keys(h.history)) {
        if (!h.history[key]) continue;
        const day = Number(key);
        if (!Number.isFinite(day)) continue;
        logs.push({
          id: profileId + ':hl' + (logCounter++),
          profileId,
          habitId: id,
          localDate: dayToDate(day),
          status: 'completed',
          completedAt: nowISO
        });
      }
    }
  }
  return { habits, logs };
}

export function mapLegacyToTasks(state: LegacyAppState, profileId: string, nowISO: string): Task[] {
  const src = state.tasks;
  if (!src || typeof src !== 'object') return [];
  const out: Task[] = [];
  for (const key of Object.keys(src)) {
    const raw = (src as Record<string, unknown>)[key];
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as { title?: string; completed?: boolean; total?: number; lastDay?: number };
    const id = profileId + ':t:' + key;
    out.push({
      id,
      profileId,
      title: t.title && t.title.trim() ? t.title.trim() : 'Задача',
      status: t.completed ? 'completed' : 'active',
      priority: 2,
      difficulty: 1,
      createdAt: nowISO,
      updatedAt: nowISO,
      completedAt: t.completed ? nowISO : undefined
    });
  }
  return out;
}

const LEGACY_ACHIEVEMENT_ALIASES: Record<string, string> = {
  'first-step': 'first-step',
  'firstStep': 'first-step',
  'xp-1000': 'xp-1000',
  'level-10': 'level-10',
  'streak-7': 'streak-7',
  'streak-30': 'streak-30',
  'quests-10': 'quests-10',
  'habits-100': 'habits-100',
  'goals-5': 'goals-5'
};

export function mapLegacyToAchievements(
  state: LegacyAppState, profileId: string, nowISO: string
): UserAchievement[] {
  const src = state.ach;
  if (!src || typeof src !== 'object') return [];
  const valid = new Set(ACHIEVEMENTS.map((a) => a.code));
  const out: UserAchievement[] = [];
  let counter = 0;
  for (const key of Object.keys(src)) {
    const mapped = LEGACY_ACHIEVEMENT_ALIASES[key] || key;
    if (!valid.has(mapped)) continue;
    const raw = src[key];
    const ts = typeof raw === 'number' ? raw : (raw && typeof raw === 'object' && 'at' in raw ? raw.at : undefined);
    out.push({
      id: profileId + ':ua' + (counter++),
      profileId,
      achievementCode: mapped,
      unlockedAt: ts ? msToIso(ts) : nowISO
    });
  }
  return out;
}

export function mapLegacyToJournal(
  state: LegacyAppState, profileId: string, nowISO: string
): JournalEntry[] {
  const src = state.days;
  if (!src || typeof src !== 'object') return [];
  const out: JournalEntry[] = [];
  for (const dayKey of Object.keys(src)) {
    const day = Number(dayKey);
    if (!Number.isFinite(day)) continue;
    const d = src[dayKey];
    if (!d || !Array.isArray(d.notes)) continue;
    const localDate = dayToDate(day);
    for (let i = 0; i < d.notes.length; i++) {
      const n = d.notes[i];
      if (!n || !n.text) continue;
      const text = n.text.trim();
      if (!text) continue;
      out.push({
        id: profileId + ':j' + dayKey + ':' + i,
        profileId,
        title: undefined,
        text,
        localDate,
        createdAt: n.ts ? msToIso(n.ts) : nowISO,
        updatedAt: n.ts ? msToIso(n.ts) : nowISO,
        mediaIds: [],
        links: []
      });
    }
  }
  return out;
}

export function mapLegacyProgressEvent(
  state: LegacyAppState, profileId: string, nowISO: string
): ProgressEvent | null {
  const xp = state.xp;
  if (!Number.isFinite(xp) || (xp as number) <= 0) return null;
  return {
    id: profileId + ':legacy-xp',
    profileId,
    entityType: 'achievement',
    entityId: 'legacy-import',
    eventType: 'award' as const,
    points: xp as number,
    occurredAt: nowISO,
    idempotencyKey: 'legacy:xp:' + profileId
  };
}

export function mapLegacyMetadata(state: LegacyAppState, nowISO: string): { key: string; value: string; updatedAt: string } {
  return {
    key: 'legacy-import',
    value: JSON.stringify({
      level: state.level || 1,
      coins: state.coins || 0,
      onboarded: !!state.onboarded,
      sound: state.sound !== false,
      loginStreak: state.loginStreak || 0,
      lastLogin: state.lastLogin || 0,
      created: state.created || 0,
      appVersion: state.meta?.appVersion || 'unknown'
    }),
    updatedAt: nowISO
  };
}
`,

  'src/infrastructure/migrations/migration.ts': `import type { VeroquestDB } from '../database/db';
import type { LegacyAppState } from './legacy-types';
import {
  makeProfileId, mapLegacyAchievements, mapLegacyMetadata, mapLegacyProgressEvent,
  mapLegacyToGoals, mapLegacyToHabits, mapLegacyToJournal, mapLegacyToProfile, mapLegacyToTasks
} from './mapper';
import { seedSystemCategories } from '../../domain/category/category';

export interface MigrationResult {
  profileId: string;
  profile: boolean;
  categories: number;
  goals: number;
  habits: number;
  habitLogs: number;
  tasks: number;
  achievements: number;
  journal: number;
  progressEvent: boolean;
  metadata: boolean;
}

export function validateLegacyShape(raw: unknown): LegacyAppState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Legacy state must be an object');
  return raw as LegacyAppState;
}

export async function migrateLegacyToV1(
  db: VeroquestDB, raw: unknown, fallbackProfileId: string, nowISO: string
): Promise<MigrationResult> {
  const state = validateLegacyShape(raw);
  const profileId = makeProfileId(state, fallbackProfileId);

  const profile = mapLegacyToProfile(state, profileId, nowISO);
  const goals = mapLegacyToGoals(state, profileId, nowISO);
  const { habits, logs } = mapLegacyToHabits(state, profileId, nowISO);
  const tasks = mapLegacyToTasks(state, profileId, nowISO);
  const achievements = mapLegacyToAchievements(state, profileId, nowISO);
  const journal = mapLegacyToJournal(state, profileId, nowISO);
  const progressEvent = mapLegacyProgressEvent(state, profileId, nowISO);
  const metadata = mapLegacyMetadata(state, nowISO);
  const categories = seedSystemCategories(profileId, nowISO);

  await db.transaction('rw',
    db.profiles, db.categories, db.goals, db.habits, db.habitLogs,
    db.tasks, db.userAchievements, db.journalEntries, db.progressEvents, db.metadata,
    async () => {
      await db.profiles.put(profile);
      await db.categories.bulkPut(categories);
      if (goals.length) await db.goals.bulkPut(goals);
      if (habits.length) await db.habits.bulkPut(habits);
      if (logs.length) await db.habitLogs.bulkPut(logs);
      if (tasks.length) await db.tasks.bulkPut(tasks);
      if (achievements.length) await db.userAchievements.bulkPut(achievements);
      if (journal.length) await db.journalEntries.bulkPut(journal);
      if (progressEvent) await db.progressEvents.put(progressEvent);
      await db.metadata.put(metadata);
    });

  return {
    profileId,
    profile: true,
    categories: categories.length,
    goals: goals.length,
    habits: habits.length,
    habitLogs: logs.length,
    tasks: tasks.length,
    achievements: achievements.length,
    journal: journal.length,
    progressEvent: !!progressEvent,
    metadata: true
  };
}
`,

  'tests/unit/infrastructure/migrations.test.ts': `import { describe, expect, it } from 'vitest';
import {
  dayToDate, mapLegacyAchievements, mapLegacyMetadata, mapLegacyProgressEvent,
  mapLegacyToGoals, mapLegacyToHabits, mapLegacyToJournal, mapLegacyToProfile, mapLegacyToTasks
} from '../../../src/infrastructure/migrations/mapper';
import { validateLegacyShape } from '../../../src/infrastructure/migrations/migration';
import type { LegacyAppState } from '../../../src/infrastructure/migrations/legacy-types';

const NOW = '2026-12-13T10:00:00.000Z';
const PID = 'p-legacy';

const state = (): LegacyAppState => ({
  v: 4,
  lang: 'ru',
  name: 'Герой',
  level: 5,
  xp: 420,
  coins: 30,
  onboarded: true,
  demo: false,
  created: 20000,
  prefs: { theme: 'oled' },
  meta: { deviceId: PID, updatedAt: 1767225600000, appVersion: '4.0.0' },
  goals: [
    { id: 'g1', cat: 'training', target: 100, unit: 'км', progress: 40, created: 1767225600000, deadline: 1798761600000, status: 'active', linked: false, doneAt: 0, updatedAt: 1767225600000 },
    { cat: 'reading', target: 30, unit: 'книг', progress: 30, status: 'done', doneAt: 1767300000000 }
  ],
  habits: [
    { id: 'h1', name: 'Вода', emoji: '💧', history: { '20001': true, '20002': true, '20003': false } },
    { name: 'Чтение', history: { '20005': true } }
  ],
  days: {
    '20001': { notes: [{ id: 'n1', text: 'Первая заметка', ts: 1767225600000 }] },
    '20002': { notes: [{ text: 'Вторая', ts: 1767300000000 }, { text: '   ' }] }
  },
  ach: { 'first-step': 1767225600000, 'streak-7': { at: 1767300000000 }, 'unknown-code': 123 }
});

describe('migration mapper', () => {
  it('dayToDate конвертирует номер дня в YYYY-MM-DD', () => {
    expect(dayToDate(0)).toBe('1970-01-01');
    expect(dayToDate(20000)).toBe('2024-10-12');
    expect(dayToDate(NaN)).toBe('1970-01-01');
  });

  it('profile: дефолты, тема, язык', () => {
    const p = mapLegacyToProfile(state(), PID, NOW);
    expect(p.id).toBe(PID);
    expect(p.name).toBe('Герой');
    expect(p.settings.theme).toBe('oled');
    expect(p.settings.language).toBe('ru');
    expect(p.settings.weekStartsOn).toBe(1);
    expect(p.isDemo).toBe(false);
  });

  it('profile: пустое имя заменяется, theme=default→dark', () => {
    const empty = mapLegacyToProfile({ ...state(), name: '   ' }, PID, NOW);
    expect(empty.name).toBe('Герой');
    const def = mapLegacyToProfile({ ...state(), prefs: { theme: 'default' } }, PID, NOW);
    expect(def.settings.theme).toBe('dark');
  });

  it('goals: добавляет заголовок, отбрасывает невалидные cat', () => {
    const goals = mapLegacyToGoals(state(), PID, NOW);
    expect(goals.length).toBe(2);
    expect(goals[0].id).toBe('g1');
    expect(goals[0].cat).toBe('training');
    expect(goals[1].id).toBe(PID + ':g1');
    expect(goals[1].title).toBe('Цель 2');
    expect(goals[1].cat).toBe('reading');
    expect(goals[1].status).toBe('done');
  });

  it('goals: невалидный cat → life', () => {
    const goals = mapLegacyToGoals({ goals: [{ cat: 'weird', target: 10 }] }, PID, NOW);
    expect(goals[0].cat).toBe('life');
  });

  it('habits + logs: история преобразуется в HabitLog', () => {
    const { habits, logs } = mapLegacyToHabits(state(), PID, NOW);
    expect(habits.length).toBe(2);
    expect(habits[0].frequency).toEqual({ kind: 'daily' });
    expect(habits[0].title).toBe('Вода');
    expect(logs.length).toBe(3);
    expect(logs.every((l) => l.status === 'completed')).toBe(true);
    expect(logs.every((l) => l.profileId === PID)).toBe(true);
  });

  it('habits: без имени — пропускается', () => {
    const { habits } = mapLegacyToHabits({ habits: [{ id: 'x' }, { name: '   ' }] }, PID, NOW);
    expect(habits.length).toBe(0);
  });

  it('tasks: legacy-объект → Task[]', () => {
    const tasks = mapLegacyToTasks({ tasks: { a: { title: 'A', completed: true }, b: { title: 'B' } } }, PID, NOW);
    expect(tasks.length).toBe(2);
    const done = tasks.find((t) => t.status === 'completed');
    expect(done?.title).toBe('A');
    expect(done?.priority).toBe(2);
  });

  it('achievements: алиасы, неизвестные коды отбрасываются', () => {
    const ach = mapLegacyToAchievements(state(), PID, NOW);
    const codes = ach.map((a) => a.achievementCode).sort();
    expect(codes).toEqual(['first-step', 'streak-7']);
    expect(ach[0].profileId).toBe(PID);
  });

  it('journal: заметки из days, пустые пропускаются', () => {
    const j = mapLegacyToJournal(state(), PID, NOW);
    expect(j.length).toBe(2);
    expect(j[0].text).toBe('Первая заметка');
    expect(j[0].mediaIds).toEqual([]);
    expect(j[0].links).toEqual([]);
    expect(j[1].text).toBe('Вторая');
  });

  it('progressEvent: xp > 0 даёт событие с идемпотентным ключом', () => {
    const ev = mapLegacyProgressEvent(state(), PID, NOW);
    expect(ev).not.toBeNull();
    expect(ev?.points).toBe(420);
    expect(ev?.idempotencyKey).toBe('legacy:xp:' + PID);
    expect(mapLegacyProgressEvent({ xp: 0 }, PID, NOW)).toBeNull();
    expect(mapLegacyProgressEvent({}, PID, NOW)).toBeNull();
  });

  it('metadata: агрегаты сохраняются как JSON', () => {
    const m = mapLegacyMetadata(state(), NOW);
    expect(m.key).toBe('legacy-import');
    const parsed = JSON.parse(m.value);
    expect(parsed.level).toBe(5);
    expect(parsed.coins).toBe(30);
    expect(parsed.onboarded).toBe(true);
  });

  it('validateLegacyShape: отклоняет не-объекты', () => {
    expect(() => validateLegacyShape(null)).toThrow();
    expect(() => validateLegacyShape([])).toThrow();
    expect(() => validateLegacyShape('x')).toThrow();
    expect(validateLegacyShape({ v: 4 })).toEqual({ v: 4 });
  });

  it('полный пример даёт детерминированный результат', () => {
    const a = mapLegacyToProfile(state(), PID, NOW);
    const b = mapLegacyToProfile(state(), PID, NOW);
    expect(a).toEqual(b);
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('VQ-005: миграция legacy → V1.0 создана (4 файла).');
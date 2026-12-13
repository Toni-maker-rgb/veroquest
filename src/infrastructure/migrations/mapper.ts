import type { Profile } from '../../domain/profile/types';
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
        profileId,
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
    if (!h || !h.name || !h.name.trim()) continue;
    const id = h.id || profileId + ':h' + i;
    habits.push({
      id,
      profileId,
      title: h.name.trim(),
      description: h.emoji,
      frequency: { kind: 'daily' },
      createdAt: nowISO,
      updatedAt: nowISO,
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
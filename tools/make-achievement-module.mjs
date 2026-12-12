import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/achievement/types.ts': `export type AchievementCondition =
  | { kind: 'totalXp'; atLeast: number }
  | { kind: 'level'; atLeast: number }
  | { kind: 'taskCompletions'; atLeast: number }
  | { kind: 'questCompletions'; atLeast: number }
  | { kind: 'habitCompletions'; atLeast: number }
  | { kind: 'goalsCompleted'; atLeast: number }
  | { kind: 'streak'; atLeast: number }
  | { kind: 'activeDays'; atLeast: number }
  | { kind: 'indexValue'; atLeast: number }
  | { kind: 'allOf'; conditions: AchievementCondition[] };

export interface Achievement {
  id: string;
  code: string;
  title: string;
  description: string;
  condition: AchievementCondition;
  rewardXp: number;
  icon?: string;
}

export interface UserAchievement {
  id: string;
  profileId: string;
  achievementCode: string;
  unlockedAt: string;
}

export interface AchievementContext {
  totalXp: number;
  level: number;
  taskCompletions: number;
  questCompletions: number;
  habitCompletions: number;
  goalsCompleted: number;
  streakCurrent: number;
  activeDays: number;
  indexValue: number;
}

export interface AchievementRewardClaim {
  idempotencyKey: string;
  achievementCode: string;
  points: number;
  occurredAt: string;
}

export interface AchievementView {
  achievement: Achievement;
  unlocked: boolean;
  current: number;
  target: number;
  ratio: number;
}
`,
  'src/domain/achievement/achievement.ts': `import type {
  Achievement, AchievementCondition, AchievementContext, AchievementRewardClaim,
  AchievementView, UserAchievement
} from './types';

export function matchCondition(c: AchievementCondition, ctx: AchievementContext): boolean {
  switch (c.kind) {
    case 'totalXp': return ctx.totalXp >= c.atLeast;
    case 'level': return ctx.level >= c.atLeast;
    case 'taskCompletions': return ctx.taskCompletions >= c.atLeast;
    case 'questCompletions': return ctx.questCompletions >= c.atLeast;
    case 'habitCompletions': return ctx.habitCompletions >= c.atLeast;
    case 'goalsCompleted': return ctx.goalsCompleted >= c.atLeast;
    case 'streak': return ctx.streakCurrent >= c.atLeast;
    case 'activeDays': return ctx.activeDays >= c.atLeast;
    case 'indexValue': return ctx.indexValue >= c.atLeast;
    case 'allOf': return c.conditions.length > 0 && c.conditions.every((x) => matchCondition(x, ctx));
    default: return false;
  }
}

export function conditionProgress(c: AchievementCondition, ctx: AchievementContext): { current: number; target: number } {
  switch (c.kind) {
    case 'totalXp': return { current: ctx.totalXp, target: c.atLeast };
    case 'level': return { current: ctx.level, target: c.atLeast };
    case 'taskCompletions': return { current: ctx.taskCompletions, target: c.atLeast };
    case 'questCompletions': return { current: ctx.questCompletions, target: c.atLeast };
    case 'habitCompletions': return { current: ctx.habitCompletions, target: c.atLeast };
    case 'goalsCompleted': return { current: ctx.goalsCompleted, target: c.atLeast };
    case 'streak': return { current: ctx.streakCurrent, target: c.atLeast };
    case 'activeDays': return { current: ctx.activeDays, target: c.atLeast };
    case 'indexValue': return { current: ctx.indexValue, target: c.atLeast };
    case 'allOf': {
      if (c.conditions.length === 0) return { current: 0, target: 1 };
      const sum = c.conditions.reduce((a, x) => {
        const p = conditionProgress(x, ctx);
        return a + (p.target > 0 ? Math.min(1, p.current / p.target) : 1);
      }, 0);
      return { current: Math.round((sum / c.conditions.length) * 100), target: 100 };
    }
    default: return { current: 0, target: 1 };
  }
}

export function validateRegistry(registry: Achievement[]): void {
  const seen = new Set<string>();
  for (const a of registry) {
    if (!a.code || seen.has(a.code)) throw new Error('Achievement codes must be unique and non-empty');
    seen.add(a.code);
    if (!a.title.trim()) throw new Error('Achievement title is required');
    if (!Number.isInteger(a.rewardXp) || a.rewardXp < 0) throw new Error('rewardXp must be integer >= 0');
  }
}

export function evaluateAchievements(
  registry: Achievement[],
  ctx: AchievementContext,
  unlocked: UserAchievement[],
  profileId: string,
  nowISO: string,
  newId: () => string
): { unlocked: UserAchievement[]; newly: UserAchievement[]; claims: AchievementRewardClaim[] } {
  const have = new Set(unlocked.map((u) => u.achievementCode));
  const newly: UserAchievement[] = [];
  const claims: AchievementRewardClaim[] = [];
  for (const a of registry) {
    if (have.has(a.code)) continue;
    if (!matchCondition(a.condition, ctx)) continue;
    have.add(a.code);
    newly.push({ id: newId(), profileId, achievementCode: a.code, unlockedAt: nowISO });
    if (a.rewardXp > 0) {
      claims.push({ idempotencyKey: 'achievement:' + a.code, achievementCode: a.code, points: a.rewardXp, occurredAt: nowISO });
    }
  }
  return { unlocked: [...unlocked, ...newly], newly, claims };
}

export function progressTowards(
  registry: Achievement[], ctx: AchievementContext, unlocked: UserAchievement[]
): AchievementView[] {
  const have = new Set(unlocked.map((u) => u.achievementCode));
  return registry.map((a) => {
    const p = conditionProgress(a.condition, ctx);
    return {
      achievement: a,
      unlocked: have.has(a.code),
      current: p.current,
      target: p.target,
      ratio: p.target > 0 ? Math.min(1, p.current / p.target) : 1
    };
  });
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'a-first', code: 'first-step', title: 'Первый шаг', description: 'Первое выполнение задачи', condition: { kind: 'taskCompletions', atLeast: 1 }, rewardXp: 20, icon: '🌱' },
  { id: 'a-xp1k', code: 'xp-1000', title: 'Тысяча', description: 'Накопить 1000 XP', condition: { kind: 'totalXp', atLeast: 1000 }, rewardXp: 50, icon: '⚡' },
  { id: 'a-lvl10', code: 'level-10', title: 'Десятый уровень', description: 'Достичь 10 уровня', condition: { kind: 'level', atLeast: 10 }, rewardXp: 100, icon: '🏅' },
  { id: 'a-streak7', code: 'streak-7', title: 'Неделя подряд', description: 'Серия 7 дней', condition: { kind: 'streak', atLeast: 7 }, rewardXp: 60, icon: '🔥' },
  { id: 'a-streak30', code: 'streak-30', title: 'Месяц подряд', description: 'Серия 30 дней', condition: { kind: 'streak', atLeast: 30 }, rewardXp: 200, icon: '🌋' },
  { id: 'a-quests10', code: 'quests-10', title: 'Охотник за квестами', description: 'Завершить 10 квестов', condition: { kind: 'questCompletions', atLeast: 10 }, rewardXp: 80, icon: '⚔️' },
  { id: 'a-habits100', code: 'habits-100', title: 'Сотня отметок', description: '100 выполнений привычек', condition: { kind: 'habitCompletions', atLeast: 100 }, rewardXp: 80, icon: '🌿' },
  { id: 'a-index2k', code: 'index-2000', title: 'Удвоение', description: 'Индекс 2000', condition: { kind: 'indexValue', atLeast: 2000 }, rewardXp: 120, icon: '📈' },
  { id: 'a-days100', code: 'active-100', title: 'Сотня дней', description: '100 активных дней', condition: { kind: 'activeDays', atLeast: 100 }, rewardXp: 150, icon: '🗓' },
  { id: 'a-goals5', code: 'goals-5', title: 'Пять целей', description: 'Закрыть 5 целей', condition: { kind: 'goalsCompleted', atLeast: 5 }, rewardXp: 100, icon: '🎯' }
];
`,
  'tests/unit/domain/achievement.test.ts': `import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS, conditionProgress, evaluateAchievements, matchCondition,
  progressTowards, validateRegistry
} from '../../../src/domain/achievement/achievement';
import type { Achievement, AchievementContext, UserAchievement } from '../../../src/domain/achievement/types';

const NOW = '2026-12-10T08:00:00.000Z';
const ctx = (over: Partial<AchievementContext> = {}): AchievementContext => ({
  totalXp: 0, level: 1, taskCompletions: 0, questCompletions: 0, habitCompletions: 0,
  goalsCompleted: 0, streakCurrent: 0, activeDays: 0, indexValue: 1000, ...over
});
const counter = () => { let n = 0; return () => 'u' + (++n); };
const rich = ctx({ totalXp: 1000, level: 10, taskCompletions: 1, streakCurrent: 7 });

describe('domain/achievement', () => {
  it('автовыдача при выполнении условий, claim-ключи стабильны', () => {
    const r = evaluateAchievements(ACHIEVEMENTS, rich, [], 'p1', NOW, counter());
    expect(r.newly.map((u) => u.achievementCode)).toEqual(['first-step', 'xp-1000', 'level-10', 'streak-7']);
    expect(r.claims.map((c) => c.idempotencyKey)).toEqual([
      'achievement:first-step', 'achievement:xp-1000', 'achievement:level-10', 'achievement:streak-7'
    ]);
    expect(r.claims.map((c) => c.points)).toEqual([20, 50, 100, 60]);
  });

  it('повторная проверка не создаёт дубликатов', () => {
    const first = evaluateAchievements(ACHIEVEMENTS, rich, [], 'p1', NOW, counter());
    const second = evaluateAchievements(ACHIEVEMENTS, rich, first.unlocked, 'p1', NOW, counter());
    expect(second.newly.length).toBe(0);
    expect(second.claims.length).toBe(0);
    expect(second.unlocked.length).toBe(4);
  });

  it('уже выданные пропускаются даже при истинном условии', () => {
    const pre: UserAchievement[] = [{ id: 'x', profileId: 'p1', achievementCode: 'first-step', unlockedAt: NOW }];
    const r = evaluateAchievements(ACHIEVEMENTS, rich, pre, 'p1', NOW, counter());
    expect(r.newly.some((u) => u.achievementCode === 'first-step')).toBe(false);
  });

  it('неизвестный kind условия безопасен (форвард-совместимость)', () => {
    const future = { kind: 'futureKind', atLeast: 1 } as unknown as Achievement['condition'];
    expect(matchCondition(future, rich)).toBe(false);
    const reg: Achievement[] = [{ id: 'f', code: 'future', title: 'F', description: '', condition: future, rewardXp: 10 }];
    expect(evaluateAchievements(reg, rich, [], 'p1', NOW, counter()).newly.length).toBe(0);
  });

  it('allOf: композиция условий', () => {
    const comp: Achievement['condition'] = {
      kind: 'allOf',
      conditions: [{ kind: 'taskCompletions', atLeast: 1 }, { kind: 'streak', atLeast: 7 }]
    };
    expect(matchCondition(comp, rich)).toBe(true);
    expect(matchCondition(comp, ctx({ taskCompletions: 1, streakCurrent: 6 }))).toBe(false);
    expect(conditionProgress(comp, ctx({ taskCompletions: 1, streakCurrent: 7 })).current).toBe(100);
  });

  it('валидация реестра: дубли кодов и дробная награда запрещены', () => {
    expect(() => validateRegistry([ACHIEVEMENTS[0], ACHIEVEMENTS[0]])).toThrow();
    expect(() => validateRegistry([{ ...ACHIEVEMENTS[0], rewardXp: 1.5 }])).toThrow();
    expect(() => validateRegistry(ACHIEVEMENTS)).not.toThrow();
  });

  it('расширяемость: новая запись без смены формы хранилища', () => {
    const extra: Achievement = { id: 'x', code: 'custom-1', title: 'Своя', description: '', condition: { kind: 'activeDays', atLeast: 3 }, rewardXp: 5 };
    const r = evaluateAchievements([...ACHIEVEMENTS, extra], ctx({ activeDays: 3 }), [], 'p1', NOW, counter());
    const rec = r.newly.find((u) => u.achievementCode === 'custom-1');
    expect(rec).toBeDefined();
    expect(Object.keys(rec as UserAchievement).sort()).toEqual(['achievementCode', 'id', 'profileId', 'unlockedAt']);
  });

  it('нулевая награда: выдача есть, claim нет', () => {
    const zero: Achievement = { id: 'z', code: 'zero', title: 'Z', description: '', condition: { kind: 'level', atLeast: 1 }, rewardXp: 0 };
    const r = evaluateAchievements([zero], ctx(), [], 'p1', NOW, counter());
    expect(r.newly.length).toBe(1);
    expect(r.claims.length).toBe(0);
  });

  it('граница условия: >= включает, ниже — нет', () => {
    expect(matchCondition({ kind: 'totalXp', atLeast: 1000 }, ctx({ totalXp: 999 }))).toBe(false);
    expect(matchCondition({ kind: 'totalXp', atLeast: 1000 }, ctx({ totalXp: 1000 }))).toBe(true);
  });

  it('progressTowards: ratio, clamp и флаг выдачи', () => {
    const views = progressTowards(ACHIEVEMENTS, ctx({ totalXp: 500, taskCompletions: 1 }), [
      { id: 'x', profileId: 'p1', achievementCode: 'first-step', unlockedAt: NOW }
    ]);
    const xp = views.find((v) => v.achievement.code === 'xp-1000');
    const first = views.find((v) => v.achievement.code === 'first-step');
    expect(xp?.ratio).toBe(0.5);
    expect(xp?.unlocked).toBe(false);
    expect(first?.unlocked).toBe(true);
    expect(first?.ratio).toBe(1);
    const over = progressTowards(ACHIEVEMENTS, ctx({ totalXp: 5000 }), []);
    expect(over.find((v) => v.achievement.code === 'xp-1000')?.ratio).toBe(1);
  });

  it('детерминированный порядок и инъекция id', () => {
    const r = evaluateAchievements(ACHIEVEMENTS, rich, [], 'p1', NOW, counter());
    expect(r.newly.map((u) => u.id)).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(r.newly.every((u) => u.unlockedAt === NOW && u.profileId === 'p1')).toBe(true);
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/achievement создан: 3 файла.');
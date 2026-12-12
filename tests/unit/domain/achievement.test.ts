import { describe, expect, it } from 'vitest';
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

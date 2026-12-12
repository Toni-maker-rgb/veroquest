import type {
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

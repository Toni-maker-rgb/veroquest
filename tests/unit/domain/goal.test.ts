import { describe, expect, it } from 'vitest';
import { createGoal, goalReward, goalsOfProfile, isGoalOverdue, updateGoalProgress } from '../../../src/domain/goal/goal';
import type { Goal, GoalDraft } from '../../../src/domain/goal/types';

const DAY = 20000;
const NOW = 1767225600000;
const LATER = 1767312000000;

const draft = (over: Partial<GoalDraft> = {}): GoalDraft => ({
  title: 'Пробежать 100 км',
  cat: 'training',
  target: 100,
  unit: 'км',
  deadline: DAY + 60,
  linked: true,
  ...over
});

const mk = (over: Partial<GoalDraft> = {}): Goal => createGoal('g1', 'p1', draft(over), DAY, NOW);

describe('domain/goal', () => {
  it('валидация создания', () => {
    expect(() => createGoal('g1', '  ', draft(), DAY, NOW)).toThrow();
    expect(() => mk({ title: '   ' })).toThrow();
    expect(() => mk({ target: 0 })).toThrow();
    expect(() => mk({ deadline: DAY - 1 })).toThrow();
  });

  it('createGoal: форма, владелец и инъекция времени', () => {
    const g = mk();
    expect(g.profileId).toBe('p1');
    expect(g.progress).toBe(0);
    expect(g.status).toBe('active');
    expect(g.created).toBe(DAY);
    expect(g.doneAt).toBe(0);
    expect(g.updatedAt).toBe(NOW);
  });

  it('linked: категория life всегда отвязана', () => {
    expect(mk({ cat: 'life', linked: true }).linked).toBe(false);
    expect(mk({ cat: 'training', linked: true }).linked).toBe(true);
    expect(mk({ cat: 'training', linked: false }).linked).toBe(false);
  });

  it('updateGoalProgress: рост и завершение', () => {
    const g = updateGoalProgress(mk(), 40, LATER);
    expect(g.progress).toBe(40);
    expect(g.status).toBe('active');
    expect(g.doneAt).toBe(0);
    const done = updateGoalProgress(g, 60, LATER);
    expect(done.progress).toBe(100);
    expect(done.status).toBe('done');
    expect(done.doneAt).toBe(LATER);
    expect(done.updatedAt).toBe(LATER);
  });

  it('updateGoalProgress: клампинг в 0..target', () => {
    expect(updateGoalProgress(mk(), -50, LATER).progress).toBe(0);
    expect(updateGoalProgress(mk(), 500, LATER).progress).toBe(100);
  });

  it('updateGoalProgress: откат ниже цели возвращает active, doneAt сохраняется', () => {
    const done = updateGoalProgress(mk(), 100, LATER);
    const back = updateGoalProgress(done, -10, LATER + 1000);
    expect(back.status).toBe('active');
    expect(back.progress).toBe(90);
    expect(back.doneAt).toBe(LATER);
  });

  it('isGoalOverdue: только active с прошедшим дедлайном', () => {
    const g = mk({ deadline: DAY + 10 });
    expect(isGoalOverdue(g, DAY + 11)).toBe(true);
    expect(isGoalOverdue(g, DAY + 10)).toBe(false);
    const done = updateGoalProgress(g, 100, LATER);
    expect(isGoalOverdue(done, DAY + 99)).toBe(false);
  });

  it('goalReward: span клампится 7..120 днями', () => {
    expect(goalReward(mk({ deadline: DAY + 1 }))).toEqual({ xp: 54, coins: 4 });
    expect(goalReward(mk({ deadline: DAY + 60 }))).toEqual({ xp: 160, coins: 10 });
    expect(goalReward(mk({ deadline: DAY + 500 }))).toEqual({ xp: 280, coins: 16 });
  });

  it('goalsOfProfile: изоляция по владельцу', () => {
    const a = mk();
    const b = createGoal('g2', 'p2', draft(), DAY, NOW);
    expect(goalsOfProfile([a, b], 'p1').map((g) => g.id)).toEqual(['g1']);
    expect(goalsOfProfile([a, b], 'p2').map((g) => g.id)).toEqual(['g2']);
    expect(goalsOfProfile([a, b], 'p9')).toEqual([]);
  });

  it('детерминизм: одинаковый вход даёт одинаковый выход', () => {
    expect(mk()).toEqual(mk());
    expect(updateGoalProgress(mk(), 10, LATER)).toEqual(updateGoalProgress(mk(), 10, LATER));
  });
});
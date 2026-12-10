import { describe, expect, it } from 'vitest';
import { createGoal, updateGoalProgress, isGoalOverdue, goalReward } from '../../../src/domain/goal/goal';

const draft = { title: 'Прочитать книгу', cat: 'reading' as const, target: 300, unit: 'стр', deadline: 100, linked: true };

describe('domain/goal', () => {
  it('создаёт цель с валидными данными', () => {
    const g = createGoal('g1', draft, 70);
    expect(g.status).toBe('active');
    expect(g.progress).toBe(0);
    expect(g.linked).toBe(true);
  });

  it('отклоняет пустой title, target < 1, deadline в прошлом', () => {
    expect(() => createGoal('g1', { ...draft, title: '  ' }, 70)).toThrow();
    expect(() => createGoal('g1', { ...draft, target: 0 }, 70)).toThrow();
    expect(() => createGoal('g1', { ...draft, deadline: 50 }, 70)).toThrow();
  });

  it('прогресс ограничен [0, target] и завершает цель', () => {
    const g = createGoal('g1', draft, 70);
    expect(updateGoalProgress(g, -5).progress).toBe(0);
    expect(updateGoalProgress(g, 500).progress).toBe(300);
    expect(updateGoalProgress(g, 500).status).toBe('done');
  });

  it('просрочка только для активных целей', () => {
    const late = createGoal('g1', { ...draft, deadline: 70 }, 50);
    expect(isGoalOverdue(late, 100)).toBe(true);
    expect(isGoalOverdue(updateGoalProgress(late, 300), 100)).toBe(false);
  });

  it('награда детерминирована', () => {
    const g = createGoal('g1', draft, 70);
    expect(goalReward(g)).toEqual({ xp: 100, coins: 7 });
  });
});

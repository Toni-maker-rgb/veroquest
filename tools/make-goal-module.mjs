import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/goal/types.ts': `export type GoalStatus = 'active' | 'done';
export type GoalCategory = 'training' | 'finance' | 'reading' | 'health' | 'study' | 'life';

export interface Goal {
  id: string;
  title: string;
  cat: GoalCategory;
  target: number;
  unit: string;
  progress: number;
  created: number;
  deadline: number;
  status: GoalStatus;
  linked: boolean;
  doneAt: number;
  updatedAt: number;
}

export interface GoalDraft {
  title: string;
  cat: GoalCategory;
  target: number;
  unit: string;
  deadline: number;
  linked: boolean;
}

export type GoalFilter = 'all' | 'active' | 'done' | 'overdue';
export type GoalSort = 'manual' | 'deadline' | 'progress' | 'new';
`,
  'src/domain/goal/goal.ts': `import type { Goal, GoalDraft, GoalStatus } from './types';

export function createGoal(id: string, draft: GoalDraft, createdDay: number): Goal {
  if (!draft.title.trim()) throw new Error('Goal title is required');
  if (draft.target < 1) throw new Error('Goal target must be >= 1');
  if (draft.deadline < createdDay) throw new Error('Goal deadline cannot be in the past');

  return {
    id,
    title: draft.title,
    cat: draft.cat,
    target: draft.target,
    unit: draft.unit,
    progress: 0,
    created: createdDay,
    deadline: draft.deadline,
    status: 'active',
    linked: draft.linked && draft.cat !== 'life',
    doneAt: 0,
    updatedAt: Date.now()
  };
}

export function updateGoalProgress(goal: Goal, delta: number): Goal {
  const progress = Math.max(0, Math.min(goal.target, goal.progress + delta));
  const status: GoalStatus = progress >= goal.target ? 'done' : 'active';
  return {
    ...goal,
    progress,
    status,
    doneAt: status === 'done' ? Date.now() : goal.doneAt,
    updatedAt: Date.now()
  };
}

export function isGoalOverdue(goal: Goal, today: number): boolean {
  return goal.status === 'active' && goal.deadline < today;
}

export function goalReward(goal: Goal): { xp: number; coins: number } {
  const span = Math.max(7, Math.min(120, goal.deadline - goal.created));
  return { xp: 40 + span * 2, coins: 4 + Math.floor(span / 10) };
}
`,
  'tests/unit/domain/goal.test.ts': `import { describe, expect, it } from 'vitest';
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
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/goal создан: 3 файла.');
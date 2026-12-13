import type { Goal, GoalDraft, GoalStatus } from './types';

export function createGoal(
  id: string,
  profileId: string,
  draft: GoalDraft,
  createdDay: number,
  nowMs: number
): Goal {
  if (!profileId.trim()) throw new Error('Goal profileId is required');
  if (!draft.title.trim()) throw new Error('Goal title is required');
  if (draft.target < 1) throw new Error('Goal target must be >= 1');
  if (draft.deadline < createdDay) throw new Error('Goal deadline cannot be in the past');

  return {
    id,
    profileId,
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
    updatedAt: nowMs
  };
}

export function updateGoalProgress(goal: Goal, delta: number, nowMs: number): Goal {
  const progress = Math.max(0, Math.min(goal.target, goal.progress + delta));
  const status: GoalStatus = progress >= goal.target ? 'done' : 'active';
  return {
    ...goal,
    progress,
    status,
    doneAt: status === 'done' ? nowMs : goal.doneAt,
    updatedAt: nowMs
  };
}

export function isGoalOverdue(goal: Goal, today: number): boolean {
  return goal.status === 'active' && goal.deadline < today;
}

export function goalReward(goal: Goal): { xp: number; coins: number } {
  const span = Math.max(7, Math.min(120, goal.deadline - goal.created));
  return { xp: 40 + span * 2, coins: 4 + Math.floor(span / 10) };
}

export function goalsOfProfile(goals: Goal[], profileId: string): Goal[] {
  return goals.filter((g) => g.profileId === profileId);
}
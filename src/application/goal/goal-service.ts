import type { Goal, GoalDraft } from '../../domain/goal/types';
import { createGoal, goalReward, isGoalOverdue, updateGoalProgress } from '../../domain/goal/goal';
import type { ProgressEvent } from '../../domain/progress/types';
import { applyAward, reverseAward, totalXp } from '../../domain/progress/events';
import { levelProgress } from '../../domain/progress/xp';
import type { GoalActionResult, GoalServiceDeps } from './types';

const DAY_MS = 86400000;

export class GoalService {
  constructor(private readonly deps: GoalServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private nowMs(): number {
    return Date.parse(this.deps.nowISO());
  }

  private today(): number {
    return Math.floor(this.nowMs() / DAY_MS);
  }

  private async loadGoal(goalId: string): Promise<Goal> {
    const g = await this.db.goals.get(goalId);
    if (!g) throw new Error('Unknown goal');
    return g;
  }

  private async loadProgress(profileId: string): Promise<ProgressEvent[]> {
    return this.db.progressEvents.where('profileId').equals(profileId).toArray();
  }

  private async snapshot(goal: Goal, changed: boolean): Promise<GoalActionResult> {
    const progress = await this.loadProgress(goal.profileId);
    const xp = totalXp(progress);
    return {
      goal,
      changed,
      totalXp: xp,
      level: levelProgress(xp).level,
      overdue: isGoalOverdue(goal, this.today())
    };
  }

  private completionKey(goalId: string, generation: number): string {
    const base = 'goal:' + goalId + ':done';
    return generation === 0 ? base : base + '#' + (generation + 1);
  }

  private async awardCompletion(goal: Goal): Promise<void> {
    const progress = await this.loadProgress(goal.profileId);
    const base = 'goal:' + goal.id + ':done';
    const prior = progress.filter(
      (e) => e.entityType === 'achievement' && e.entityId === goal.id &&
        (e.idempotencyKey === base || e.idempotencyKey.startsWith(base + '#')) &&
        e.eventType === 'award'
    ).length;

    const reward = goalReward(goal);
    const award: ProgressEvent = {
      id: this.deps.newId(),
      profileId: goal.profileId,
      entityType: 'achievement',
      entityId: goal.id,
      eventType: 'award',
      points: reward.xp,
      occurredAt: this.deps.nowISO(),
      idempotencyKey: this.completionKey(goal.id, prior)
    };

    const applied = applyAward(progress, award);
    await this.db.transaction('rw', [this.db.goals, this.db.progressEvents], async () => {
      await this.db.goals.put(goal);
      if (applied.accepted) await this.db.progressEvents.add(award);
    });
  }

  private async reverseCompletion(goal: Goal): Promise<void> {
    const progress = await this.loadProgress(goal.profileId);
    const base = 'goal:' + goal.id + ':done';
    const reversedIds = new Set(
      progress.filter((e) => e.eventType === 'reversal' && e.reversalOf).map((e) => e.reversalOf as string)
    );
    const active = progress.filter(
      (e) => e.eventType === 'award' && e.entityId === goal.id &&
        (e.idempotencyKey === base || e.idempotencyKey.startsWith(base + '#')) &&
        !reversedIds.has(e.id)
    );
    const target = active[active.length - 1];

    await this.db.transaction('rw', [this.db.goals, this.db.progressEvents], async () => {
      await this.db.goals.put(goal);
      if (target) {
        const rev = reverseAward(progress, target.id, this.deps.newId(), this.deps.nowISO());
        if (rev.accepted && rev.reversal) await this.db.progressEvents.add(rev.reversal);
      }
    });
  }

  async list(profileId: string): Promise<Goal[]> {
    return this.db.goals.where('profileId').equals(profileId).toArray();
  }

  async create(profileId: string, draft: GoalDraft): Promise<Goal> {
    const goal = createGoal(this.deps.newId(), profileId, draft, this.today(), this.nowMs());
    await this.db.goals.add(goal);
    return goal;
  }

  async addProgress(goalId: string, delta: number): Promise<GoalActionResult> {
    const goal = await this.loadGoal(goalId);
    const wasDone = goal.status === 'done';
    const next = updateGoalProgress(goal, delta, this.nowMs());
    const isDone = next.status === 'done';

    if (next.progress === goal.progress && wasDone === isDone) {
      return this.snapshot(goal, false);
    }

    if (!wasDone && isDone) await this.awardCompletion(next);
    else if (wasDone && !isDone) await this.reverseCompletion(next);
    else await this.db.goals.put(next);

    return this.snapshot(next, true);
  }

  async setProgress(goalId: string, value: number): Promise<GoalActionResult> {
    const goal = await this.loadGoal(goalId);
    return this.addProgress(goalId, value - goal.progress);
  }

  async complete(goalId: string): Promise<GoalActionResult> {
    const goal = await this.loadGoal(goalId);
    if (goal.status === 'done') return this.snapshot(goal, false);
    return this.addProgress(goalId, goal.target - goal.progress);
  }

  async reopen(goalId: string): Promise<GoalActionResult> {
    const goal = await this.loadGoal(goalId);
    if (goal.status !== 'done') return this.snapshot(goal, false);
    return this.addProgress(goalId, -1);
  }

  async remove(goalId: string): Promise<{ removed: boolean; totalXp: number }> {
    const goal = await this.loadGoal(goalId);
    if (goal.status === 'done') await this.reverseCompletion(goal);
    await this.db.goals.delete(goalId);
    const xp = totalXp(await this.loadProgress(goal.profileId));
    return { removed: true, totalXp: xp };
  }

  async overdueList(profileId: string): Promise<Goal[]> {
    const all = await this.list(profileId);
    const today = this.today();
    return all.filter((g) => isGoalOverdue(g, today));
  }
}
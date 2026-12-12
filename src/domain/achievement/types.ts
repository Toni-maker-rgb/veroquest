export type AchievementCondition =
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

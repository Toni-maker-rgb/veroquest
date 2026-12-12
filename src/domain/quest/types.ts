export type QuestStatus = 'available' | 'active' | 'completed' | 'failed';
export type QuestDifficulty = 1 | 2 | 3 | 4 | 5;

export interface QuestStep {
  id: string;
  title: string;
  completedAt?: string;
  linkedTaskId?: string;
}

export interface Quest {
  id: string;
  profileId: string;
  title: string;
  description?: string;
  status: QuestStatus;
  difficulty: QuestDifficulty;
  rewardXp: number;
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  autoComplete: boolean;
  steps: QuestStep[];
}

export interface QuestStepDraft { id: string; title: string; linkedTaskId?: string }

export interface QuestDraft {
  title: string;
  description?: string;
  difficulty: QuestDifficulty;
  rewardXp: number;
  startsAt?: string;
  endsAt?: string;
  autoComplete?: boolean;
  steps?: QuestStepDraft[];
}

export interface QuestRewardClaim {
  idempotencyKey: string;
  questId: string;
  points: number;
  occurredAt: string;
}

export interface QuestEditPatch { title?: string; description?: string; endsAt?: string }

export interface QuestTemplate {
  id: string;
  title: string;
  description?: string;
  difficulty: QuestDifficulty;
  rewardXp: number;
  autoComplete?: boolean;
  steps: Array<{ title: string; linkedTaskId?: string }>;
}

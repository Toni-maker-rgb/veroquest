export type ProgressEntityType = 'task' | 'habit' | 'quest' | 'achievement';
export type ProgressEventType = 'award' | 'reversal';

export interface ProgressEvent {
  id: string;
  profileId: string;
  entityType: ProgressEntityType;
  entityId: string;
  eventType: ProgressEventType;
  points: number;
  occurredAt: string;
  idempotencyKey: string;
  reversalOf?: string;
}

export interface LevelProgress {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

export type IndexDayKind = 'start' | 'gain' | 'miss' | 'freeze' | 'pending';

export interface IndexPoint { date: string; value: number; delta: number; kind: IndexDayKind }

export interface IndexResult { value: number; series: IndexPoint[]; algorithmVersion: number }

export interface ActivityStreak { current: number; best: number }

export interface PeriodTotals { from: string; to: string; points: number; events: number; activeDays: number }

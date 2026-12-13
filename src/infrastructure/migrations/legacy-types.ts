export interface LegacyHabit {
  id?: string;
  name?: string;
  emoji?: string;
  history?: Record<string, boolean>;
}

export interface LegacyGoal {
  id?: string;
  cat?: string;
  title?: string;
  target?: number;
  unit?: string;
  progress?: number;
  created?: number;
  deadline?: number;
  status?: 'active' | 'done';
  linked?: boolean;
  doneAt?: number;
  updatedAt?: number;
}

export interface LegacyDayNote {
  id?: string;
  text?: string;
  ts?: number;
}

export interface LegacyDay {
  done?: number;
  xp?: number;
  missed?: number;
  crash?: boolean;
  mood?: number | null;
  notes?: LegacyDayNote[];
  log?: string[];
  photos?: number;
  ts?: number;
}

export interface LegacyAchievements {
  [code: string]: number | { at?: number };
}

export interface LegacyMeta {
  deviceId?: string;
  deviceName?: string;
  updatedAt?: number;
  appVersion?: string;
  lastSync?: number;
  devices?: Record<string, { name?: string; lastSeen?: number }>;
}

export interface LegacyPrefs {
  range?: number;
  gFilter?: string;
  gSort?: string;
  theme?: string;
  goalsTab?: string;
}

export interface LegacyAppState {
  v?: number;
  lang?: string;
  name?: string;
  level?: number;
  xp?: number;
  coins?: number;
  onboarded?: boolean;
  demo?: boolean;
  sound?: boolean;
  cats?: Record<string, unknown>;
  tasks?: Record<string, unknown>;
  goals?: LegacyGoal[];
  habits?: LegacyHabit[];
  days?: Record<string, LegacyDay>;
  ach?: LegacyAchievements;
  meta?: LegacyMeta;
  prefs?: LegacyPrefs;
  created?: number;
  lastLogin?: number;
  loginStreak?: number;
  [key: string]: unknown;
}

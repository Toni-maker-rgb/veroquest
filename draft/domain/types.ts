export type Lang = 'ru' | 'en';
export type CategoryId = 'training' | 'finance' | 'reading' | 'health' | 'study';
export type GoalCategory = CategoryId | 'life';
export type ScreenId = 'today' | 'category' | 'assets' | 'calendar' | 'goals' | 'insights' | 'profile' | 'sync';
export type FeedKind = 'up' | 'crash' | 'fail' | 'break' | 'goal' | 'focus' | 'tamper';
export type GoalFilter = 'all' | 'active' | 'done' | 'overdue';
export type GoalSort = 'manual' | 'deadline' | 'progress' | 'new';
export type PomoMode = 'focus' | 'break' | 'long';
export type ThemeId = 'default' | 'oled';

export interface TaskDef {
  id: string;
  cat: CategoryId;
  diff: number;
  ru: string;
  en: string;
  cp: number;
  xp: number;
  min: number;
  time: number;
  asset: number;
}

export interface ActiveChallenge { cat: CategoryId; start: number; deadline: number }
export interface TaskRec { lastDay: number; total: number }
export interface CatState { cp: number; done: number; streak: number; lastDay: number }

export interface Note { id: string; text: string; ts: number }
export interface LogEntry { n: string; c: CategoryId; x: number }

export interface DayRecord {
  done: number;
  xp: number;
  missed: number;
  crash: boolean;
  mood: number | null;
  notes: Note[];
  log: LogEntry[];
  photos: number;
  ts: number;
}

export interface SeriesPoint { d: number; v: number }
export interface FeedItem { ts: number; d: number; kind: FeedKind; label: string; points: number; pct: number }

export interface AssetState {
  value: number;
  peak: number;
  started: boolean;
  crashedEver: boolean;
  lastProcessed: number;
  series: SeriesPoint[];
  feed: FeedItem[];
}

export interface Goal {
  id: string;
  title: string;
  cat: GoalCategory;
  target: number;
  unit: string;
  progress: number;
  created: number;
  deadline: number;
  status: 'active' | 'done';
  linked: boolean;
  doneAt: number;
  updatedAt: number;
}

export interface Habit { id: string; emoji: string; name: string; history: Record<string, boolean>; updatedAt?: number }
export interface StreakState { n: number; best: number; lastDay: number }

export interface Counters {
  challenges: number;
  fast: number;
  quests: number;
  goalsDone: number;
  focus: number;
  focusMin: number;
  freezeUsed: boolean;
  comeback: boolean;
  syncs: number;
  photos: number;
  legacyTasks: number;
}

export interface PomoState { mode: PomoMode; dur: number; left: number; running: boolean; endAt: number }
export interface ProLicense { id: string; sku: string; name: string; issued: number }
export interface DeviceInfo { name: string; lastSeen: number }
export interface Incident { ts: number; kind: 'tamper' | 'code' }

export interface Meta {
  deviceId: string;
  deviceName: string;
  updatedAt: number;
  appVersion: string;
  lastSync: number;
  devices: Record<string, DeviceInfo>;
}

export interface SecurityState { tampered: boolean; pinEver: boolean; incidents: Incident[] }

export interface Prefs {
  range: number;
  gFilter: GoalFilter;
  gSort: GoalSort;
  theme: ThemeId;
  goalsTab: 'goals' | 'habits';
}

export interface Quest { day: number; cat: CategoryId; id: string; done: boolean }
export interface DayEvent { day: number; type: 'xp' | 'coins' | 'freeze' }
export interface Reminder { time: string; lastDay: number }

export interface AppState {
  v: number;
  lang: Lang;
  name: string;
  level: number;
  xp: number;
  coins: number;
  onboarded: boolean;
  demo: boolean;
  sound: boolean;
  cats: Record<CategoryId, CatState>;
  tasks: Record<string, TaskRec>;
  active: Record<string, ActiveChallenge>;
  cooldown: Record<string, number>;
  reroll: Partial<Record<CategoryId, number>>;
  combo: { day: number; n: number };
  quest: Quest | null;
  event: DayEvent | null;
  streak: StreakState;
  freezes: number;
  shields: number;
  freezeUsedDay: number;
  boostUntil: number;
  ach: Record<string, number>;
  goals: Goal[];
  habits: Habit[];
  days: Record<string, DayRecord>;
  asset: AssetState;
  counters: Counters;
  prefs: Prefs;
  pomo: PomoState;
  pro: ProLicense | null;
  meta: Meta;
  security: SecurityState;
  reminder: Reminder;
    mirrorDismissedDay: number;
  deleted: Record<string, number>;
  lastLogin: number;
  loginStreak: number;
  created: number;
}

export interface Envelope {
  v: number;
  app: 'veroquest';
  deviceId: string;
  updatedAt: number;
  data: AppState;
  sig: string;
  alg: 'hmac' | 'fnv';
  watermark?: string;
}

export interface PhotoRecord {
  id: string;
  day: string;
  ts: number;
  w: number;
  h: number;
  size: number;
  cap: string;
  blob: Blob;
}

export interface Route { screen: ScreenId; cat: CategoryId }

export type DrawerState =
  | { type: 'day'; d: number }
  | { type: 'goal'; id: string };

export interface ModalState {
  type: 'goalForm' | 'name' | 'pinSet' | 'pinOff' | 'pro' | 'confirm' | 'donate' | 'changelog' | 'viewSave';
  id?: string;
  err?: string;
  title?: string;
  text?: string;
  op?: 'reset' | 'wipe' | 'restore' | 'import' | 'goalBulkDelete';
  ts?: number;
  data?: unknown;
  ids?: string[];
}

export interface ToastAction { label: string; fn: () => void }

export interface AchievementDef {
  id: string;
  icon: string;
  ru: string;
  en: string;
  dru: string;
  den: string;
  f: (s: AppState) => boolean;
}
// VQ-003 · Zod-схемы доменных сущностей (ТЗ §3: все импортируемые данные проходят валидацию)
// Схемы проверяют структуру и возвращают domain-типы; бизнес-правила остаются в domain/.
import { z } from 'zod';
import type { Profile, ProfileSettings } from '../../domain/profile/types';
import type { Task, TaskEvent, RecurrenceRule } from '../../domain/task/types';
import type { Habit, HabitLog } from '../../domain/habit/types';
import type { Category } from '../../domain/category/types';
import type { Quest, QuestStep } from '../../domain/quest/types';
import type { Goal } from '../../domain/goal/types';
import type { ProgressEvent } from '../../domain/progress/types';
import type { Achievement, UserAchievement, AchievementCondition } from '../../domain/achievement/types';
import type { JournalEntry, EntryLink, MediaMeta, ImageMime } from '../../domain/journal/types';

export const isoDateRE = /^\d{4}-\d{2}-\d{2}$/;
const isoDateTime = z.string().min(10).refine(
  (s) => !Number.isNaN(Date.parse(s)),
  { message: 'expected ISO datetime' }
);
const localDate = z.string().regex(isoDateRE, 'expected YYYY-MM-DD');
const idField = z.string().min(1).max(128);
const titleField = z.string().min(1).max(500);
const optionalText = (max: number) => z.string().max(max).optional();
const weekday = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]);
const difficulty = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

// ── Profile ────────────────────────────────────────────────────────────────
export const profileSettingsSchema = z.object({
  language: z.union([z.literal('ru'), z.literal('en')]),
  theme: z.union([z.literal('dark'), z.literal('oled'), z.literal('light')]),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  timezone: z.string().min(1).max(64)
}).strict();

export const profileSchema: z.ZodType<Profile> = z.object({
  id: idField,
  name: titleField,
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  isDemo: z.boolean(),
  archivedAt: isoDateTime.optional(),
  settings: profileSettingsSchema
}).strict();

// ── Tasks ──────────────────────────────────────────────────────────────────
export const recurrenceRuleSchema: z.ZodType<RecurrenceRule> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }).strict(),
  z.object({ kind: z.literal('weekdays'), days: z.array(weekday).min(1).max(7) }).strict(),
  z.object({ kind: z.literal('everyNDays'), n: z.number().int().min(2).max(366) }).strict()
]);

export const taskSchema: z.ZodType<Task> = z.object({
  id: idField,
  profileId: idField,
  title: titleField,
  description: optionalText(5000),
  categoryId: idField.optional(),
  status: z.union([z.literal('active'), z.literal('completed'), z.literal('cancelled'), z.literal('archived')]),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  difficulty,
  dueAt: isoDateTime.optional(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  completedAt: isoDateTime.optional(),
  archivedAt: isoDateTime.optional(),
  recurrence: recurrenceRuleSchema.optional()
}).strict();

export const taskEventSchema: z.ZodType<TaskEvent> = z.object({
  id: idField,
  profileId: idField,
  taskId: idField,
  type: z.union([z.literal('task_completed'), z.literal('task_completion_reversed')]),
  occurredAt: isoDateTime,
  idempotencyKey: z.string().min(1).max(256),
  reversalOf: idField.optional()
}).strict();

// ── Habits ─────────────────────────────────────────────────────────────────
export const habitFrequencySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }).strict(),
  z.object({ kind: z.literal('weekdays'), days: z.array(weekday).min(1).max(7) }).strict(),
  z.object({ kind: z.literal('timesPerWeek'), times: z.number().int().min(1).max(7) }).strict()
]);

export const habitPauseSchema = z.object({ from: localDate, to: localDate.optional() }).strict();

export const habitSchema = z.object({
  id: idField,
  profileId: idField,
  title: titleField,
  description: optionalText(5000),
  frequency: habitFrequencySchema,
  categoryId: idField.optional(),
  targetPerDay: z.number().int().min(1).max(20),
  pauses: z.array(habitPauseSchema).max(1000),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  archivedAt: isoDateTime.optional()
}).strict();

export const habitLogSchema: z.ZodType<HabitLog> = z.object({
  id: idField,
  profileId: idField,
  habitId: idField,
  localDate,
  status: z.union([z.literal('completed'), z.literal('skipped'), z.literal('missed')]),
  completedAt: isoDateTime.optional(),
  note: optionalText(2000)
}).strict();

// ── Categories ─────────────────────────────────────────────────────────────
export const categorySchema: z.ZodType<Category> = z.object({
  id: idField,
  profileId: idField,
  title: titleField,
  icon: optionalText(64),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isSystem: z.boolean(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  archivedAt: isoDateTime.optional()
}).strict();

// ── Quests ─────────────────────────────────────────────────────────────────
export const questStepSchema: z.ZodType<QuestStep> = z.object({
  id: idField,
  title: titleField,
  completedAt: isoDateTime.optional(),
  linkedTaskId: idField.optional()
}).strict();

export const questSchema: z.ZodType<Quest> = z.object({
  id: idField,
  profileId: idField,
  title: titleField,
  description: optionalText(5000),
  status: z.union([z.literal('available'), z.literal('active'), z.literal('completed'), z.literal('failed')]),
  difficulty,
  rewardXp: z.number().int().min(0).max(1_000_000),
  startsAt: isoDateTime.optional(),
  endsAt: isoDateTime.optional(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  completedAt: isoDateTime.optional(),
  autoComplete: z.boolean(),
  steps: z.array(questStepSchema).max(200)
}).strict();

// ── Goals ──────────────────────────────────────────────────────────────────
export const goalSchema: z.ZodType<Goal> = z.object({
  id: idField,
  title: titleField,
  cat: z.union([
    z.literal('training'), z.literal('finance'), z.literal('reading'),
    z.literal('health'), z.literal('study'), z.literal('life')
  ]),
  target: z.number().finite().nonnegative(),
  unit: z.string().min(0).max(32),
  progress: z.number().finite().nonnegative(),
  created: z.number().finite(),
  deadline: z.number().finite(),
  status: z.union([z.literal('active'), z.literal('done')]),
  linked: z.boolean(),
  doneAt: z.number().finite(),
  updatedAt: z.number().finite()
}).strict();

// ── Progress events ────────────────────────────────────────────────────────
export const progressEventSchema: z.ZodType<ProgressEvent> = z.object({
  id: idField,
  profileId: idField,
  entityType: z.union([z.literal('task'), z.literal('habit'), z.literal('quest'), z.literal('achievement')]),
  entityId: idField,
  eventType: z.union([z.literal('award'), z.literal('reversal')]),
  points: z.number().int().min(-1_000_000).max(1_000_000),
  occurredAt: isoDateTime,
  idempotencyKey: z.string().min(1).max(256),
  reversalOf: idField.optional()
}).strict();

// ── Achievements ───────────────────────────────────────────────────────────
export const achievementConditionSchema: z.ZodType<AchievementCondition> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('totalXp'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('level'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('taskCompletions'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('questCompletions'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('habitCompletions'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('goalsCompleted'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('streak'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('activeDays'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('indexValue'), atLeast: z.number().int().nonnegative() }).strict(),
    z.object({ kind: z.literal('allOf'), conditions: z.array(achievementConditionSchema).min(1).max(10) }).strict()
  ])
);

export const achievementSchema: z.ZodType<Achievement> = z.object({
  id: idField,
  code: z.string().regex(/^[a-z0-9_.:-]{1,64}$/),
  title: titleField,
  description: z.string().min(1).max(1000),
  condition: achievementConditionSchema,
  rewardXp: z.number().int().min(0).max(1_000_000),
  icon: optionalText(64)
}).strict();

export const userAchievementSchema: z.ZodType<UserAchievement> = z.object({
  id: idField,
  profileId: idField,
  achievementCode: z.string().min(1).max(64),
  unlockedAt: isoDateTime
}).strict();

// ── Journal & media ────────────────────────────────────────────────────────
export const imageMimeSchema: z.ZodType<ImageMime> = z.union([
  z.literal('image/png'), z.literal('image/jpeg'), z.literal('image/gif'), z.literal('image/webp')
]);

export const entryLinkSchema: z.ZodType<EntryLink> = z.object({
  entityType: z.union([z.literal('goal'), z.literal('task'), z.literal('quest')]),
  entityId: idField
}).strict();

export const journalEntrySchema: z.ZodType<JournalEntry> = z.object({
  id: idField,
  profileId: idField,
  title: optionalText(120),
  text: z.string().min(0).max(20000),
  localDate,
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  mediaIds: z.array(idField).max(10),
  links: z.array(entryLinkSchema).max(20),
  archivedAt: isoDateTime.optional()
}).strict();

export const mediaMetaSchema: z.ZodType<MediaMeta> = z.object({
  id: idField,
  profileId: idField,
  mimeType: imageMimeSchema,
  size: z.number().int().min(1).max(8 * 1024 * 1024),
  createdAt: isoDateTime,
  fileName: optionalText(255)
}).strict();

// ── Non-domain records ─────────────────────────────────────────────────────
export const pomodoroSessionSchema = z.object({
  id: idField,
  profileId: idField,
  taskId: idField.optional(),
  mode: z.union([z.literal('focus'), z.literal('short-break'), z.literal('long-break')]),
  plannedSeconds: z.number().int().min(1).max(24 * 3600),
  actualSeconds: z.number().int().min(0).max(24 * 3600),
  startedAt: isoDateTime,
  endedAt: isoDateTime.optional(),
  status: z.union([z.literal('completed'), z.literal('interrupted')])
}).strict();
export type PomodoroSessionRecord = z.infer<typeof pomodoroSessionSchema>;

export const licensePayloadSchema = z.object({
  licenseId: z.string().min(1).max(128),
  sku: z.literal('pro'),
  issuedAt: isoDateTime,
  customerReference: optionalText(255),
  productVersion: optionalText(32)
}).strict();
export type LicensePayloadRecord = z.infer<typeof licensePayloadSchema>;

export const licenseRecordSchema = z.object({
  licenseId: z.string().min(1).max(128),
  sku: z.literal('pro'),
  formatVersion: z.number().int().min(1),
  payload: licensePayloadSchema,
  signature: z.string().min(16).max(4096),
  activatedAt: isoDateTime,
  source: z.union([z.literal('code'), z.literal('file'), z.literal('backup')])
}).strict();
export type LicenseRecord = z.infer<typeof licenseRecordSchema>;

export const syncQueueItemSchema = z.object({
  id: idField,
  profileId: idField,
  kind: z.string().min(1).max(64),
  payload: z.unknown(),
  queuedAt: isoDateTime
}).strict();
export type SyncQueueItem = z.infer<typeof syncQueueItemSchema>;

export const metadataRecordSchema = z.object({
  key: z.string().min(1).max(128),
  value: z.unknown(),
  updatedAt: isoDateTime
}).strict();
export type MetadataRecord = z.infer<typeof metadataRecordSchema>;

export const settingsRecordSchema = z.object({
  profileId: idField,
  activeProfileId: idField.optional(),
  analyticsConsent: z.boolean(),
  pin: z.object({
    alg: z.literal('pbkdf2'),
    salt: z.string().min(8).max(256),
    hash: z.string().min(8).max(256),
    iterations: z.number().int().min(1000).max(2_000_000)
  }).partial().optional(),
  updatedAt: isoDateTime
}).strict();
export type SettingsRecord = z.infer<typeof settingsRecordSchema>;
export type { ProfileSettings };

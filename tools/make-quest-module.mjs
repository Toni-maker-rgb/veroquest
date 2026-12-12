import fs from 'node:fs';
import path from 'node:path';

const files = {
  'src/domain/quest/types.ts': `export type QuestStatus = 'available' | 'active' | 'completed' | 'failed';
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
`,
  'src/domain/quest/quest.ts': `import type { Quest, QuestDraft, QuestEditPatch, QuestRewardClaim, QuestTemplate } from './types';

const MAX_XP = 100000;

function parseISO(s: string): number {
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw new Error('Invalid ISO date: ' + s);
  return t;
}

export function allStepsDone(q: Quest): boolean {
  return q.steps.every((s) => !!s.completedAt);
}

export function createQuest(id: string, profileId: string, draft: QuestDraft, nowISO: string): Quest {
  if (!draft.title.trim()) throw new Error('Quest title is required');
  if (!Number.isInteger(draft.difficulty) || draft.difficulty < 1 || draft.difficulty > 5) throw new Error('difficulty must be 1..5');
  if (!Number.isInteger(draft.rewardXp) || draft.rewardXp < 0 || draft.rewardXp > MAX_XP) throw new Error('rewardXp out of range');
  const steps = draft.steps ?? [];
  const seen = new Set<string>();
  for (const s of steps) {
    if (!s.id || seen.has(s.id)) throw new Error('Step ids must be unique and non-empty');
    seen.add(s.id);
    if (!s.title.trim()) throw new Error('Step title is required');
  }
  if (draft.startsAt) parseISO(draft.startsAt);
  if (draft.endsAt) parseISO(draft.endsAt);
  if (draft.startsAt && draft.endsAt && parseISO(draft.endsAt) <= parseISO(draft.startsAt)) throw new Error('endsAt must be after startsAt');
  return {
    id, profileId,
    title: draft.title.trim(),
    description: draft.description,
    status: 'available',
    difficulty: draft.difficulty,
    rewardXp: draft.rewardXp,
    startsAt: draft.startsAt,
    endsAt: draft.endsAt,
    createdAt: nowISO,
    updatedAt: nowISO,
    autoComplete: draft.autoComplete === true,
    steps: steps.map((s) => ({ id: s.id, title: s.title.trim(), linkedTaskId: s.linkedTaskId }))
  };
}

export function startQuest(q: Quest, nowISO: string): { quest: Quest; changed: boolean } {
  if (q.status !== 'available') return { quest: q, changed: false };
  return { quest: { ...q, status: 'active', updatedAt: nowISO }, changed: true };
}

export function completeStep(q: Quest, stepId: string, nowISO: string): { quest: Quest; changed: boolean } {
  if (q.status !== 'active') return { quest: q, changed: false };
  const i = q.steps.findIndex((s) => s.id === stepId);
  if (i < 0 || q.steps[i].completedAt) return { quest: q, changed: false };
  const steps = q.steps.map((s, k) => (k === i ? { ...s, completedAt: nowISO } : s));
  return { quest: { ...q, steps, updatedAt: nowISO }, changed: true };
}

export function undoStep(q: Quest, stepId: string, nowISO: string): { quest: Quest; changed: boolean } {
  if (q.status !== 'active') return { quest: q, changed: false };
  const i = q.steps.findIndex((s) => s.id === stepId);
  if (i < 0 || !q.steps[i].completedAt) return { quest: q, changed: false };
  const steps = q.steps.map((s, k) => {
    if (k !== i) return s;
    const next = { ...s };
    delete next.completedAt;
    return next;
  });
  return { quest: { ...q, steps, updatedAt: nowISO }, changed: true };
}

function finish(q: Quest, nowISO: string): { quest: Quest; claim: QuestRewardClaim } {
  return {
    quest: { ...q, status: 'completed', completedAt: nowISO, updatedAt: nowISO },
    claim: { idempotencyKey: 'quest:' + q.id, questId: q.id, points: q.rewardXp, occurredAt: nowISO }
  };
}

export function completeQuest(q: Quest, nowISO: string): { quest: Quest; changed: boolean; claim?: QuestRewardClaim } {
  if (q.status !== 'active' || !allStepsDone(q)) return { quest: q, changed: false };
  const f = finish(q, nowISO);
  return { quest: f.quest, changed: true, claim: f.claim };
}

export function cancelQuest(q: Quest, nowISO: string): { quest: Quest; changed: boolean } {
  if (q.status === 'completed' || q.status === 'failed') return { quest: q, changed: false };
  return { quest: { ...q, status: 'failed', updatedAt: nowISO }, changed: true };
}

export function expireIfDue(q: Quest, nowISO: string): { quest: Quest; expired: boolean } {
  if (q.status !== 'active' || !q.endsAt || parseISO(q.endsAt) >= parseISO(nowISO)) return { quest: q, expired: false };
  return { quest: { ...q, status: 'failed', updatedAt: nowISO }, expired: true };
}

export function syncLinkedTasks(
  q: Quest, completedTaskIds: string[], nowISO: string
): { quest: Quest; changed: boolean; claim?: QuestRewardClaim } {
  if (q.status !== 'active' || !q.autoComplete) return { quest: q, changed: false };
  const done = new Set(completedTaskIds);
  let changed = false;
  const steps = q.steps.map((s) => {
    if (!s.completedAt && s.linkedTaskId && done.has(s.linkedTaskId)) { changed = true; return { ...s, completedAt: nowISO }; }
    return s;
  });
  if (!changed) return { quest: q, changed: false };
  const next = { ...q, steps, updatedAt: nowISO };
  if (allStepsDone(next)) {
    const f = finish(next, nowISO);
    return { quest: f.quest, changed: true, claim: f.claim };
  }
  return { quest: next, changed: true };
}

export function editQuest(q: Quest, patch: QuestEditPatch, nowISO: string): { quest: Quest; changed: boolean } {
  if (q.status === 'completed' || q.status === 'failed') return { quest: q, changed: false };
  if (patch.title !== undefined && !patch.title.trim()) throw new Error('Quest title is required');
  if (patch.endsAt !== undefined) {
    parseISO(patch.endsAt);
    if (q.startsAt && parseISO(patch.endsAt) <= parseISO(q.startsAt)) throw new Error('endsAt must be after startsAt');
  }
  const next: Quest = {
    ...q,
    title: patch.title !== undefined ? patch.title.trim() : q.title,
    description: patch.description !== undefined ? patch.description : q.description,
    endsAt: patch.endsAt !== undefined ? patch.endsAt : q.endsAt,
    updatedAt: nowISO
  };
  const changed = next.title !== q.title || next.description !== q.description || next.endsAt !== q.endsAt;
  return { quest: changed ? next : q, changed };
}

export function questHistory(quests: Quest[]): Quest[] {
  return quests
    .filter((q) => q.status === 'completed' || q.status === 'failed')
    .sort((a, b) => {
      const ka = a.completedAt ?? a.updatedAt;
      const kb = b.completedAt ?? b.updatedAt;
      return kb < ka ? -1 : kb > ka ? 1 : 0;
    });
}

export const QUEST_TEMPLATES: QuestTemplate[] = [
  {
    id: 'tpl-first-week',
    title: 'Первая неделя',
    description: 'Три шага входа в ритм',
    difficulty: 1,
    rewardXp: 60,
    steps: [{ title: 'Завести профиль' }, { title: 'Выполнить первое задание' }, { title: 'Отметить привычку' }]
  },
  {
    id: 'tpl-deep-work',
    title: 'Глубокая работа',
    description: 'Три фокус-сессии по 25 минут',
    difficulty: 3,
    rewardXp: 120,
    steps: [{ title: 'Сессия 1' }, { title: 'Сессия 2' }, { title: 'Сессия 3' }]
  }
];

export function questFromTemplate(
  t: QuestTemplate, profileId: string, ids: { quest: string; steps: string[] }, nowISO: string
): Quest {
  if (ids.steps.length !== t.steps.length) throw new Error('Step ids count must match template');
  return createQuest(ids.quest, profileId, {
    title: t.title,
    description: t.description,
    difficulty: t.difficulty,
    rewardXp: t.rewardXp,
    autoComplete: t.autoComplete,
    steps: t.steps.map((s, i) => ({ id: ids.steps[i], title: s.title, linkedTaskId: s.linkedTaskId }))
  }, nowISO);
}
`,
  'tests/unit/domain/quest.test.ts': `import { describe, expect, it } from 'vitest';
import {
  allStepsDone, cancelQuest, completeQuest, completeStep, createQuest, editQuest,
  expireIfDue, questFromTemplate, questHistory, QUEST_TEMPLATES, startQuest,
  syncLinkedTasks, undoStep
} from '../../../src/domain/quest/quest';
import type { Quest, QuestDraft } from '../../../src/domain/quest/types';

const NOW = '2026-12-10T08:00:00.000Z';
const LATER = '2026-12-11T08:00:00.000Z';
const draft = (over: Partial<QuestDraft> = {}): QuestDraft => ({
  title: 'Квест', difficulty: 2, rewardXp: 80,
  steps: [{ id: 's1', title: 'Шаг 1' }, { id: 's2', title: 'Шаг 2' }],
  ...over
});
const mk = (over: Partial<QuestDraft> = {}): Quest => createQuest('q1', 'p1', draft(over), NOW);
const active = (over: Partial<QuestDraft> = {}): Quest => startQuest(mk(over), NOW).quest;
const bothDone = (over: Partial<QuestDraft> = {}): Quest => {
  let q = active(over);
  q = completeStep(q, 's1', NOW).quest;
  q = completeStep(q, 's2', NOW).quest;
  return q;
};

describe('domain/quest', () => {
  it('валидация создания', () => {
    expect(() => mk({ title: '  ' })).toThrow();
    expect(() => mk({ difficulty: 6 as Quest['difficulty'] })).toThrow();
    expect(() => mk({ rewardXp: -1 })).toThrow();
    expect(() => mk({ steps: [{ id: 's1', title: 'a' }, { id: 's1', title: 'b' }] })).toThrow();
    expect(() => mk({ steps: [{ id: 's1', title: ' ' }] })).toThrow();
    expect(() => mk({ startsAt: LATER, endsAt: NOW })).toThrow();
  });

  it('start идемпотентен, терминальные статусы неприкосновенны', () => {
    const q = mk();
    const a = startQuest(q, NOW);
    expect(a.changed).toBe(true);
    expect(startQuest(a.quest, LATER).changed).toBe(false);
    const done = completeQuest(bothDone(), NOW).quest;
    expect(startQuest(done, LATER).changed).toBe(false);
    expect(cancelQuest(done, LATER).changed).toBe(false);
  });

  it('шаги: только active, идемпотентно, undo до завершения', () => {
    const q = mk();
    expect(completeStep(q, 's1', NOW).changed).toBe(false);
    let a = active();
    const once = completeStep(a, 's1', NOW);
    expect(once.changed).toBe(true);
    expect(completeStep(once.quest, 's1', LATER).changed).toBe(false);
    a = once.quest;
    const undone = undoStep(a, 's1', LATER);
    expect(undone.changed).toBe(true);
    expect(undone.quest.steps[0].completedAt).toBeUndefined();
    expect(undoStep(undone.quest, 's1', LATER).changed).toBe(false);
  });

  it('награда один раз: claim только при переходе, ключ стабилен', () => {
    const partial = completeStep(active(), 's1', NOW).quest;
    expect(completeQuest(partial, NOW).claim).toBeUndefined();
    const first = completeQuest(bothDone(), NOW);
    expect(first.changed).toBe(true);
    expect(first.claim?.idempotencyKey).toBe('quest:q1');
    expect(first.claim?.points).toBe(80);
    const second = completeQuest(first.quest, LATER);
    expect(second.changed).toBe(false);
    expect(second.claim).toBeUndefined();
    expect(second.quest.completedAt).toBe(NOW);
  });

  it('отмена без награды, история сохраняет завершённые', () => {
    const c = cancelQuest(active(), NOW);
    expect(c.changed).toBe(true);
    expect(c.quest.status).toBe('failed');
    const done = completeQuest(bothDone(), NOW).quest;
    const hist = questHistory([c.quest, done, mk()]);
    expect(hist.length).toBe(2);
    expect(hist[0].id).toBe(done.id);
  });

  it('просрочка: только active с прошедшим endsAt', () => {
    const due = active({ endsAt: NOW });
    expect(expireIfDue(due, LATER).expired).toBe(true);
    expect(expireIfDue(due, LATER).quest.status).toBe('failed');
    expect(expireIfDue(active({ endsAt: LATER }), NOW).expired).toBe(false);
    expect(expireIfDue(mk({ endsAt: NOW }), LATER).expired).toBe(false);
  });

  it('без явного правила связанные задачи не двигают квест', () => {
    const q = active({ steps: [{ id: 's1', title: 'a', linkedTaskId: 't1' }] });
    const r = syncLinkedTasks(q, ['t1'], NOW);
    expect(r.changed).toBe(false);
    expect(r.quest.steps[0].completedAt).toBeUndefined();
  });

  it('с явным правилом: шаги закрываются, claim при полном закрытии', () => {
    const q = active({
      autoComplete: true,
      steps: [{ id: 's1', title: 'a', linkedTaskId: 't1' }, { id: 's2', title: 'b', linkedTaskId: 't2' }]
    });
    const partial = syncLinkedTasks(q, ['t1'], NOW);
    expect(partial.changed).toBe(true);
    expect(partial.claim).toBeUndefined();
    const full = syncLinkedTasks(partial.quest, ['t2'], LATER);
    expect(full.quest.status).toBe('completed');
    expect(full.claim?.idempotencyKey).toBe('quest:q1');
    expect(syncLinkedTasks(full.quest, ['t1', 't2'], LATER).changed).toBe(false);
  });

  it('правка только до завершения', () => {
    const e = editQuest(active(), { title: 'Новое имя' }, LATER);
    expect(e.changed).toBe(true);
    expect(e.quest.title).toBe('Новое имя');
    const done = completeQuest(bothDone(), NOW).quest;
    expect(editQuest(done, { title: 'Взлом' }, LATER).changed).toBe(false);
    expect(() => editQuest(active(), { title: ' ' }, LATER)).toThrow();
  });

  it('undo шага после завершения квеста невозможен', () => {
    const done = completeQuest(bothDone(), NOW).quest;
    expect(undoStep(done, 's1', LATER).changed).toBe(false);
    expect(allStepsDone(done)).toBe(true);
  });

  it('шаблоны: инстанцирование с инъекцией ids, проверка длины', () => {
    const t = QUEST_TEMPLATES[0];
    const q = questFromTemplate(t, 'p1', { quest: 'q9', steps: ['a', 'b', 'c'] }, NOW);
    expect(q.id).toBe('q9');
    expect(q.steps.length).toBe(3);
    expect(q.status).toBe('available');
    expect(() => questFromTemplate(t, 'p1', { quest: 'q9', steps: ['a'] }, NOW)).toThrow();
  });

  it('история: только терминальные, сортировка по свежести', () => {
    const old = completeQuest(bothDone(), NOW).quest;
    const fresh = { ...cancelQuest(active(), LATER).quest, id: 'q2' };
    const hist = questHistory([old, fresh, mk()]);
    expect(hist.map((q) => q.id)).toEqual(['q2', 'q1']);
  });
});
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content);
  console.log('WRITE ' + rel);
}
console.log('Модуль domain/quest создан: 3 файла.');
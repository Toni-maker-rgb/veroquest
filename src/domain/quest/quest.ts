import type { Quest, QuestDraft, QuestEditPatch, QuestRewardClaim, QuestTemplate } from './types';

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
    steps: [
      { title: 'Завести профиль' },
      { title: 'Выполнить первое задание' },
      { title: 'Отметить привычку' }
    ]
  },
  {
    id: 'tpl-deep-work',
    title: 'Глубокая работа',
    description: 'Три фокус-сессии по 25 минут',
    difficulty: 3,
    rewardXp: 120,
    steps: [
      { title: 'Сессия 1' },
      { title: 'Сессия 2' },
      { title: 'Сессия 3' }
    ]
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

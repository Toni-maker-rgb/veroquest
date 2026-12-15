import type { Quest, QuestDraft, QuestEditPatch, QuestRewardClaim } from '../../domain/quest/types';
import {
  QUEST_TEMPLATES,
  allStepsDone,
  cancelQuest,
  completeQuest,
  completeStep,
  createQuest,
  editQuest,
  expireIfDue,
  questFromTemplate,
  questHistory,
  startQuest,
  syncLinkedTasks,
  undoStep
} from '../../domain/quest/quest';
import type { ProgressEvent } from '../../domain/progress/types';
import { applyAward, totalXp } from '../../domain/progress/events';
import { levelProgress } from '../../domain/progress/xp';
import type { QuestActionResult, QuestServiceDeps, QuestSyncResult } from './types';

export class QuestService {
  constructor(private readonly deps: QuestServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private now(): string {
    return this.deps.nowISO();
  }

  private async loadQuest(questId: string): Promise<Quest> {
    const q = await this.db.quests.get(questId);
    if (!q) throw new Error('Unknown quest');
    return q;
  }

  private async loadProgress(profileId: string): Promise<ProgressEvent[]> {
    return this.db.progressEvents.where('profileId').equals(profileId).toArray();
  }

  private async snapshot(quest: Quest, changed: boolean, awarded: boolean): Promise<QuestActionResult> {
    const xp = totalXp(await this.loadProgress(quest.profileId));
    return { quest, changed, awarded, totalXp: xp, level: levelProgress(xp).level };
  }

  private async persist(quest: Quest, claim?: QuestRewardClaim): Promise<boolean> {
    if (!claim) {
      await this.db.quests.put(quest);
      return false;
    }
    const progress = await this.loadProgress(quest.profileId);
    const award: ProgressEvent = {
      id: this.deps.newId(),
      profileId: quest.profileId,
      entityType: 'quest',
      entityId: claim.questId,
      eventType: 'award',
      points: claim.points,
      occurredAt: claim.occurredAt,
      idempotencyKey: claim.idempotencyKey
    };
    const applied = applyAward(progress, award);
    await this.db.transaction('rw', [this.db.quests, this.db.progressEvents], async () => {
      await this.db.quests.put(quest);
      if (applied.accepted) await this.db.progressEvents.add(award);
    });
    return applied.accepted;
  }

  async list(profileId: string): Promise<Quest[]> {
    return this.db.quests.where('profileId').equals(profileId).toArray();
  }

  async history(profileId: string): Promise<Quest[]> {
    return questHistory(await this.list(profileId));
  }

  async create(profileId: string, draft: QuestDraft): Promise<Quest> {
    const quest = createQuest(this.deps.newId(), profileId, draft, this.now());
    await this.db.quests.add(quest);
    return quest;
  }

  async createFromTemplate(profileId: string, templateId: string): Promise<Quest> {
    const tpl = QUEST_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) throw new Error('Unknown template');
    const quest = questFromTemplate(
      tpl,
      profileId,
      { quest: this.deps.newId(), steps: tpl.steps.map(() => this.deps.newId()) },
      this.now()
    );
    await this.db.quests.add(quest);
    return quest;
  }

  async start(questId: string): Promise<QuestActionResult> {
    const q = await this.loadQuest(questId);
    const r = startQuest(q, this.now());
    if (!r.changed) return this.snapshot(q, false, false);
    await this.db.quests.put(r.quest);
    return this.snapshot(r.quest, true, false);
  }

  async completeStep(questId: string, stepId: string): Promise<QuestActionResult> {
    const q = await this.loadQuest(questId);
    const r = completeStep(q, stepId, this.now());
    if (!r.changed) return this.snapshot(q, false, false);
    await this.db.quests.put(r.quest);
    return this.snapshot(r.quest, true, false);
  }

  async undoStep(questId: string, stepId: string): Promise<QuestActionResult> {
    const q = await this.loadQuest(questId);
    const r = undoStep(q, stepId, this.now());
    if (!r.changed) return this.snapshot(q, false, false);
    await this.db.quests.put(r.quest);
    return this.snapshot(r.quest, true, false);
  }

  async complete(questId: string): Promise<QuestActionResult> {
    const q = await this.loadQuest(questId);
    const r = completeQuest(q, this.now());
    if (!r.changed) return this.snapshot(q, false, false);
    const awarded = await this.persist(r.quest, r.claim);
    return this.snapshot(r.quest, true, awarded);
  }

  async cancel(questId: string): Promise<QuestActionResult> {
    const q = await this.loadQuest(questId);
    const r = cancelQuest(q, this.now());
    if (!r.changed) return this.snapshot(q, false, false);
    await this.db.quests.put(r.quest);
    return this.snapshot(r.quest, true, false);
  }

  async edit(questId: string, patch: QuestEditPatch): Promise<QuestActionResult> {
    const q = await this.loadQuest(questId);
    const r = editQuest(q, patch, this.now());
    if (!r.changed) return this.snapshot(q, false, false);
    await this.db.quests.put(r.quest);
    return this.snapshot(r.quest, true, false);
  }

  async expireDue(profileId: string): Promise<number> {
    const all = await this.list(profileId);
    let count = 0;
    for (const q of all) {
      const r = expireIfDue(q, this.now());
      if (r.expired) {
        await this.db.quests.put(r.quest);
        count++;
      }
    }
    return count;
  }

  async syncTasks(profileId: string): Promise<QuestSyncResult> {
    const tasks = await this.db.tasks.where('profileId').equals(profileId).toArray();
    const doneIds = tasks.filter((t) => t.status === 'completed').map((t) => t.id);
    const all = await this.list(profileId);
    let updated = 0;
    let completed = 0;
    for (const q of all) {
      const r = syncLinkedTasks(q, doneIds, this.now());
      if (!r.changed) continue;
      const awarded = await this.persist(r.quest, r.claim);
      updated++;
      if (awarded) completed++;
    }
    const xp = totalXp(await this.loadProgress(profileId));
    return { updated, completed, totalXp: xp };
  }

  async canComplete(questId: string): Promise<boolean> {
    const q = await this.loadQuest(questId);
    return q.status === 'active' && allStepsDone(q);
  }
}
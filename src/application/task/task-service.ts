import type { Task, TaskDraft, TaskEvent, TaskPatch } from '../../domain/task/types';
import {
  archiveTask,
  cancelTask,
  completeTask,
  createTask,
  editTask,
  undoCompletion
} from '../../domain/task/task';
import type { ProgressEvent } from '../../domain/progress/types';
import { applyAward, netEvents, reverseAward, totalXp } from '../../domain/progress/events';
import { levelProgress, taskXp } from '../../domain/progress/xp';
import type { TaskActionResult, TaskServiceDeps } from './types';

export class TaskService {
  constructor(private readonly deps: TaskServiceDeps) {}

  private get db() {
    return this.deps.db;
  }

  private now(): string {
    return this.deps.nowISO();
  }

  private async snapshot(task: Task, changed: boolean): Promise<TaskActionResult> {
    const events = await this.db.progressEvents.where('profileId').equals(task.profileId).toArray();
    const xp = totalXp(events);
    return { task, changed, totalXp: xp, level: levelProgress(xp).level };
  }

  private async loadTask(taskId: string): Promise<Task> {
    const task = await this.db.tasks.get(taskId);
    if (!task) throw new Error('Unknown task');
    return task;
  }

  private async loadTaskEvents(taskId: string): Promise<TaskEvent[]> {
    return this.db.taskEvents.where('taskId').equals(taskId).toArray();
  }

  private async loadProgress(profileId: string): Promise<ProgressEvent[]> {
    return this.db.progressEvents.where('profileId').equals(profileId).toArray();
  }

  async list(profileId: string): Promise<Task[]> {
    return this.db.tasks.where('profileId').equals(profileId).toArray();
  }

  async create(profileId: string, draft: TaskDraft): Promise<Task> {
    const task = createTask(this.deps.newId(), profileId, draft, this.now());
    await this.db.tasks.add(task);
    return task;
  }

  async edit(taskId: string, patch: TaskPatch): Promise<TaskActionResult> {
    const task = await this.loadTask(taskId);
    const result = editTask(task, patch, this.now());
    if (result.changed) await this.db.tasks.put(result.task);
    return this.snapshot(result.task, result.changed);
  }

  async cancel(taskId: string): Promise<TaskActionResult> {
    const task = await this.loadTask(taskId);
    const result = cancelTask(task, this.now());
    if (result.changed) await this.db.tasks.put(result.task);
    return this.snapshot(result.task, result.changed);
  }

  async archive(taskId: string): Promise<TaskActionResult> {
    const task = await this.loadTask(taskId);
    const result = archiveTask(task, this.now());
    if (result.changed) await this.db.tasks.put(result.task);
    return this.snapshot(result.task, result.changed);
  }

  async complete(taskId: string, localDate?: string): Promise<TaskActionResult> {
    const task = await this.loadTask(taskId);
    const before = await this.loadTaskEvents(taskId);
    const result = completeTask(task, before, this.now(), this.deps.newId(), localDate);
    if (!result.changed) return this.snapshot(task, false);

    const added = result.events.slice(before.length);
    const claim = result.claim;

    await this.db.transaction('rw', [this.db.tasks, this.db.taskEvents, this.db.progressEvents], async () => {
      await this.db.tasks.put(result.task);
      if (added.length) await this.db.taskEvents.bulkAdd(added);
      if (claim) {
        const progress = await this.loadProgress(task.profileId);
        const award: ProgressEvent = {
          id: this.deps.newId(),
          profileId: task.profileId,
          entityType: 'task',
          entityId: task.id,
          eventType: 'award',
          points: taskXp(task.difficulty),
          occurredAt: claim.occurredAt,
          idempotencyKey: claim.idempotencyKey
        };
        const applied = applyAward(progress, award);
        if (applied.accepted) await this.db.progressEvents.add(award);
      }
    });

    return this.snapshot(result.task, true);
  }

  async undo(taskId: string, localDate?: string): Promise<TaskActionResult> {
    const task = await this.loadTask(taskId);
    const before = await this.loadTaskEvents(taskId);
    const result = undoCompletion(task, before, this.now(), this.deps.newId(), localDate);
    if (!result.changed || !result.reversal) return this.snapshot(task, false);

    const added = result.events.slice(before.length);
    const originalTaskEvent = before.find((e) => e.id === result.reversal?.reversalOf);
    const key = originalTaskEvent?.idempotencyKey;

    await this.db.transaction('rw', [this.db.tasks, this.db.taskEvents, this.db.progressEvents], async () => {
      await this.db.tasks.put(result.task);
      if (added.length) await this.db.taskEvents.bulkAdd(added);
      if (key) {
        const progress = await this.loadProgress(task.profileId);
        const original = netEvents(progress).find((e) => e.idempotencyKey === key);
        if (original) {
          const reversed = reverseAward(progress, original.id, this.deps.newId(), this.now());
          if (reversed.accepted && reversed.reversal) {
            await this.db.progressEvents.add(reversed.reversal);
          }
        }
      }
    });

    return this.snapshot(result.task, true);
  }

    async remove(taskId: string): Promise<{ removed: boolean; totalXp: number }> {
    const task = await this.loadTask(taskId);
    await this.db.tasks.delete(taskId);
    const xp = totalXp(await this.loadProgress(task.profileId));
    return { removed: true, totalXp: xp };
  }

  async progressOf(profileId: string): Promise<{ totalXp: number; level: number }> {
    const xp = totalXp(await this.loadProgress(profileId));
    return { totalXp: xp, level: levelProgress(xp).level };
  }
}
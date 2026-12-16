import type { AppContext } from '../../app/bootstrap';
import { taskHistory } from '../../domain/task/task';
import { el } from '../ui/dom';
import { L } from '../ui/labels';
import { localDateInZone } from '../../shared/utils/time';

export async function renderTaskHistory(
  container: HTMLElement, ctx: AppContext, taskId: string, timeZone: string
): Promise<void> {
  const events = await ctx.db.taskEvents.where('taskId').equals(taskId).toArray();
  const list = taskHistory(events, taskId);
  if (list.length === 0) {
    container.append(el('p', 'empty', L.noHistory));
    return;
  }
  const ul = el('ul', 'list');
  for (const e of list) {
    const when = localDateInZone(e.occurredAt, timeZone);
    const label = e.type === 'task_completed' ? L.evCompleted : L.evReversed;
    ul.append(el('li', 'row', when + ' · ' + label));
  }
  container.append(ul);
}
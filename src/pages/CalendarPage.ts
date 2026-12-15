import type { AppContext } from '../app/bootstrap';
import { buildDashboard } from '../application/queries/dashboard-query';
import { clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderCalendarPage(
  container: HTMLElement, ctx: AppContext
): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());

    container.append(el('h1', undefined, L.calendar));
    container.append(el('p', 'empty', view.localDate));

    const stats = el('div', 'stats');
    stats.append(
      el('span', undefined, L.tasks + ': ' + view.totals.tasksDoneToday + '/' + view.totals.tasksActive),
      el('span', undefined, L.habits + ': ' + view.totals.habitsDoneToday + '/' + view.totals.habitsScheduled)
    );
    container.append(stats);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

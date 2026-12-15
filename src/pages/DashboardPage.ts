import type { AppContext } from '../app/bootstrap';
import { buildDashboard } from '../application/queries/dashboard-query';
import { formatIndexValue, formatLevelBar, formatStreak, habitBadges, taskBadges, truncateTitle } from '../features/dashboard/format';
import { badge, badgeKind, button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderDashboardPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());

    const head = el('div');
    head.append(el('h1', undefined, view.profileName));
    const stats = el('div', 'stats');
    stats.append(
      el('span', undefined, formatLevelBar(view.level)),
      el('span', undefined, formatStreak(view.streak)),
      el('span', undefined, formatIndexValue(view.indexValue)),
      el('span', undefined, view.localDate)
    );
    head.append(stats);

    const barWrap = el('div', 'bar-wrap');
    const bar = el('div', 'bar');
    bar.style.width = Math.min(100, Math.max(0, view.level.progressPercent)) + '%';
    barWrap.append(bar);
    head.append(barWrap);
    container.append(head);

    container.append(el('h2', undefined, L.tasks + ' (' + view.totals.tasksActive + ' ' + L.active + ')'));
    if (view.tasks.length === 0) {
      container.append(el('p', 'empty', L.noTasks));
    } else {
      const list = el('ul', 'list');
      for (const t of view.tasks) {
        const row = el('li', t.doneToday ? 'row done' : 'row');
        row.append(el('span', 'row-title', truncateTitle(t.title)));
        for (const b of taskBadges(t)) row.append(badge(b, badgeKind(b)));
        if (!t.doneToday) {
          row.append(button(L.complete, 'act', () => {
            void ctx.tasks.complete(t.id).then(rerender);
          }));
        }
        list.append(row);
      }
      container.append(list);
    }

    container.append(el('h2', undefined, L.habits + ' (' + view.totals.habitsDoneToday + '/' + view.totals.habitsScheduled + ')'));
    if (view.habits.length === 0) {
      container.append(el('p', 'empty', L.noHabits));
    } else {
      const list = el('ul', 'list');
      for (const h of view.habits) {
        const row = el('li', h.doneToday ? 'row done' : 'row');
        row.append(el('span', 'row-title', truncateTitle(h.title)));
        for (const b of habitBadges(h)) row.append(badge(b, badgeKind(b)));
        list.append(row);
      }
      container.append(list);
    }
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

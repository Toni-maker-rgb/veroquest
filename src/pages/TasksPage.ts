import type { AppContext } from '../app/bootstrap';
import { taskBadges, truncateTitle } from '../features/dashboard/format';
import { buildDashboard } from '../application/queries/dashboard-query';
import { badge, badgeKind, button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderTasksPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());
    const todayLocal = view.localDate;
    container.append(el('h1', undefined, L.tasks));

    const addRow = el('div', 'add-row');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 200;
    input.placeholder = L.taskPlaceholder;

    const submit = (): void => {
      const title = input.value.trim();
      if (!title) return;
      input.value = '';
      void ctx.tasks.create(ctx.profileId, { title, difficulty: 1 }).then(rerender);
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    addRow.append(input, button(L.add, 'act', submit));
    container.append(addRow);

    if (view.tasks.length === 0) {
      container.append(el('p', 'empty', L.noTasks));
      return;
    }

    const list = el('ul', 'list');
    for (const t of view.tasks) {
      const row = el('li', t.doneToday ? 'row done' : 'row');
      row.append(el('span', 'row-title', truncateTitle(t.title)));
      for (const b of taskBadges(t)) row.append(badge(b, badgeKind(b)));
      if (t.doneToday) {
        row.append(button(L.undo, 'act', () => {
          void ctx.tasks.undo(t.id, todayLocal).then(rerender);
        }));
      } else {
        row.append(button(L.complete, 'act', () => {
          void ctx.tasks.complete(t.id, todayLocal).then(rerender);
        }));
      }
      row.append(button(L.delete, 'act', () => {
        if (!confirm(L.confirmDelete)) return;
        void ctx.tasks.remove(t.id).then(rerender);
      }));
      list.append(row);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

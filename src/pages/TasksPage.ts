import type { AppContext } from '../app/bootstrap';
import { taskBadges, truncateTitle } from '../features/dashboard/format';
import { buildDashboard } from '../application/queries/dashboard-query';
import { buildTaskForm } from '../features/tasks/task-form';
import { renderTaskHistory } from '../features/tasks/task-history';
import { badge, badgeKind, button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderTasksPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const view = await buildDashboard(ctx.db, ctx.profileId, ctx.nowISO());
    const todayLocal = view.localDate;
    const profile = await ctx.db.profiles.get(ctx.profileId);
    const timeZone = profile?.settings.timezone ?? 'UTC';
    const categories = (await ctx.db.categories.where('profileId').equals(ctx.profileId).toArray())
      .filter((c) => !c.archivedAt);
    const tasks = await ctx.tasks.list(ctx.profileId);

    container.append(el('h1', undefined, L.tasks));

    const createBox = el('div', 'task-create');
    const createForm = buildTaskForm({ categories });
    createBox.append(createForm.root);
    createBox.append(button(L.add, 'act', () => {
      const draft = createForm.collect();
      if (!draft.title.trim()) {
        alert(L.emptyRequired);
        return;
      }
      void ctx.tasks.create(ctx.profileId, draft).then(rerender);
    }));
    container.append(createBox);

    if (view.tasks.length === 0) {
      container.append(el('p', 'empty', L.noTasks));
      return;
    }

    const list = el('ul', 'list');
    for (const t of view.tasks) {
      const full = tasks.find((x) => x.id === t.id);
      const item = el('li', 'task-item');
      const row = el('div', t.doneToday ? 'row done' : 'row');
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

      const panel = el('div', 'task-panel');
      panel.style.display = 'none';
      row.append(button(L.details, 'act', () => {
        if (panel.childElementCount === 0 && full) {
          const editForm = buildTaskForm({ categories, initial: full });
          const wrap = el('div', 'task-edit');
          wrap.append(editForm.root);
          wrap.append(button(L.save, 'act', () => {
            void ctx.tasks.edit(full.id, editForm.collect()).then(rerender);
          }));
          const hist = el('div', 'task-history');
          wrap.append(button(L.history, 'act', () => {
            clear(hist);
            void renderTaskHistory(hist, ctx, full.id, timeZone);
          }));
          wrap.append(hist);
          panel.append(wrap);
        }
        panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
      }));

      row.append(button(L.delete, 'act', () => {
        if (!confirm(L.confirmDelete)) return;
        void ctx.tasks.remove(t.id).then(rerender);
      }));

      item.append(row, panel);
      list.append(item);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
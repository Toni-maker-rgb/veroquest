import type { AppContext } from '../app/bootstrap';
import { isGoalOverdue } from '../domain/goal/goal';
import { button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

const DAY_MS = 86400000;

export async function renderGoalsPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const goals = await ctx.db.goals.where('profileId').equals(ctx.profileId).toArray();
    const today = Math.floor(Date.parse(ctx.nowISO()) / DAY_MS);

    container.append(el('h1', undefined, L.goals));

    const addRow = el('div', 'add-row');
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.maxLength = 120;
    titleInput.placeholder = L.goalPlaceholder;

    const targetInput = document.createElement('input');
    targetInput.type = 'number';
    targetInput.min = '1';
    targetInput.value = '10';
    targetInput.style.width = '70px';

    const submit = (): void => {
      const title = titleInput.value.trim();
      const target = parseInt(targetInput.value, 10);
      if (!title || !Number.isFinite(target) || target < 1) return;
      titleInput.value = '';
      void ctx.goals.create(ctx.profileId, {
        title, target, unit: '', cat: 'life', deadline: today + 30, linked: false
      }).then(rerender);
    };
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    addRow.append(titleInput, targetInput, button(L.add, 'act', submit));
    container.append(addRow);

    const active = goals.filter((g) => g.status === 'active');
    if (active.length === 0) {
      container.append(el('p', 'empty', L.noGoals));
      return;
    }

    const list = el('ul', 'list');
    for (const g of active) {
      const overdue = isGoalOverdue(g, today);
      const pct = Math.round((g.progress / g.target) * 100);
      const row = el('li', 'row');

      const main = el('div');
      main.style.flex = '1';
      main.style.minWidth = '200px';
      main.append(el('div', 'row-title', g.title));
      main.append(el('div', 'stats', g.progress + '/' + g.target + ' ' + g.unit + ' (' + pct + '%)'));

      const barWrap = el('div', 'bar-wrap');
      const bar = el('div', 'bar');
      bar.style.width = Math.min(100, Math.max(0, pct)) + '%';
      barWrap.append(bar);
      main.append(barWrap);
      row.append(main);

      if (overdue) row.append(el('span', 'badge overdue', L.overdue));

      row.append(button(L.minus, 'act', () => {
        void ctx.goals.addProgress(g.id, -1).then(rerender);
      }));
      row.append(button(L.plus, 'act', () => {
        void ctx.goals.addProgress(g.id, 1).then(rerender);
      }));
      list.append(row);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}
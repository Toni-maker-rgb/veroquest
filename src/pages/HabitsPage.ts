import type { AppContext } from '../app/bootstrap';
import { habitStreak, isScheduledOn } from '../domain/habit/habit';
import { localDateInZone } from '../shared/utils/time';
import { button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderHabitsPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const habits = await ctx.habits.list(ctx.profileId);
    const logs = await ctx.db.habitLogs.where('profileId').equals(ctx.profileId).toArray();
    const today = localDateInZone(ctx.nowISO(), 'UTC');

    container.append(el('h1', undefined, L.habits));

    const addRow = el('div', 'add-row');
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 120;
    input.placeholder = L.habitPlaceholder;

    const submit = (): void => {
      const title = input.value.trim();
      if (!title) return;
      input.value = '';
      void ctx.habits.create(ctx.profileId, { title, frequency: { kind: 'daily' } }).then(rerender);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    addRow.append(input, button(L.add, 'act', submit));
    container.append(addRow);

    if (habits.length === 0) {
      container.append(el('p', 'empty', L.noHabits));
      return;
    }

    const list = el('ul', 'list');
    for (const h of habits) {
      if (h.archivedAt) continue;
      const scheduled = isScheduledOn(h.frequency, today);
      const st = habitStreak(logs, h, today);
      const doneCount = logs.filter((l) => l.habitId === h.id && l.localDate === today && l.status === 'completed').length;
      const doneToday = doneCount >= h.targetPerDay;

      const row = el('li', doneToday ? 'row done' : 'row');
      const title = el('span', 'row-title', h.title);
      row.append(title);

      const streakEl = el('span', 'badge today', L.streak + ' ' + st.current);
      row.append(streakEl);

      if (h.targetPerDay > 1) {
        row.append(el('span', 'badge', doneCount + '/' + h.targetPerDay));
      }

      if (scheduled && !doneToday) {
        row.append(button(L.complete, 'act', () => {
          void ctx.habits.complete(h.id, today).then(rerender);
        }));
      }
      if (doneCount > 0) {
        row.append(button(L.undo, 'act', () => {
          void ctx.habits.undo(h.id, today).then(rerender);
        }));
      }
      list.append(row);
    }
    container.append(list);
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

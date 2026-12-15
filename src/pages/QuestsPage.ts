import type { AppContext } from '../app/bootstrap';
import { QUEST_TEMPLATES } from '../domain/quest/quest';
import { button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

export async function renderQuestsPage(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  clear(container);
  try {
    const quests = await ctx.quests.list(ctx.profileId);
    container.append(el('h1', undefined, L.quests));

    container.append(el('h2', undefined, L.fromTemplate));
    const tplRow = el('div', 'add-row');
    for (const t of QUEST_TEMPLATES) {
      tplRow.append(button(t.title, 'act', () => {
        void ctx.quests.createFromTemplate(ctx.profileId, t.id).then(rerender);
      }));
    }
    container.append(tplRow);

    const available = quests.filter((q) => q.status === 'available');
    const active = quests.filter((q) => q.status === 'active');
    const done = quests.filter((q) => q.status === 'completed' || q.status === 'failed');

    if (available.length > 0) {
      container.append(el('h2', undefined, L.available));
      const list = el('ul', 'list');
      for (const q of available) {
        const row = el('li', 'row');
        row.append(el('span', 'row-title', q.title));
        row.append(el('span', 'badge', '+' + q.rewardXp + ' XP'));
        row.append(button(L.start, 'act', () => { void ctx.quests.start(q.id).then(rerender); }));
        list.append(row);
      }
      container.append(list);
    }

    if (active.length > 0) {
      container.append(el('h2', undefined, L.activeTitle));
      const list = el('ul', 'list');
      for (const q of active) {
        const row = el('li', 'row');
        const main = el('div');
        main.style.flex = '1';
        main.style.minWidth = '200px';
        main.append(el('div', 'row-title', q.title));
        for (const s of q.steps) {
          const stepRow = el('div', 'stats');
          stepRow.append(el('span', undefined, (s.completedAt ? '[x] ' : '[ ] ') + s.title));
          if (!s.completedAt) {
            stepRow.append(button('+', 'act', () => { void ctx.quests.completeStep(q.id, s.id).then(rerender); }));
          } else {
            stepRow.append(button(L.minus, 'act', () => { void ctx.quests.undoStep(q.id, s.id).then(rerender); }));
          }
          main.append(stepRow);
        }
        row.append(main);

        const allDone = q.steps.every((s) => !!s.completedAt);
        if (allDone) {
          row.append(button(L.complete, 'act', () => { void ctx.quests.complete(q.id).then(rerender); }));
        }
        row.append(button(L.cancelQuest, 'act', () => { void ctx.quests.cancel(q.id).then(rerender); }));
        list.append(row);
      }
      container.append(list);
    }

    if (done.length > 0) {
      container.append(el('h2', undefined, L.historyTitle));
      const list = el('ul', 'list');
      for (const q of done) {
        const row = el('li', 'row done');
        row.append(el('span', 'row-title', q.title));
        row.append(el('span', 'badge', q.status === 'completed' ? '+' + q.rewardXp + ' XP' : L.cancelQuest));
        list.append(row);
      }
      container.append(list);
    }

    if (available.length === 0 && active.length === 0 && done.length === 0) {
      container.append(el('p', 'empty', L.noQuests));
    }
  } catch (err) {
    showError(container, L.loadError, err);
  }
}

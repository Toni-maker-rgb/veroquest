import type { Category } from '../../domain/category/types';
import type { RecurrenceRule, Task, TaskDraft, TaskDifficulty, TaskPriority, Weekday } from '../../domain/task/types';
import { button, el } from '../ui/dom';
import { L } from '../ui/labels';

export interface TaskFormHandles {
  root: HTMLElement;
  collect: () => TaskDraft;
}

export function buildTaskForm(opts: { categories: Category[]; initial?: Task }): TaskFormHandles {
  const initial = opts.initial;

  const line = (labelText: string, control: HTMLElement): HTMLElement => {
    const row = el('div', 'form-row');
    row.style.display = 'flex';
    row.style.flexWrap = 'wrap';
    row.style.gap = '8px';
    row.style.alignItems = 'center';
    row.style.marginBottom = '8px';
    row.append(el('label', undefined, labelText), control);
    return row;
  };

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.maxLength = 200;
  titleInput.placeholder = L.taskPlaceholder;
  titleInput.value = initial?.title ?? '';

  const descInput = document.createElement('input');
  descInput.type = 'text';
  descInput.maxLength = 500;
  descInput.placeholder = L.description;
  descInput.value = initial?.description ?? '';

  const catSelect = document.createElement('select');
  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = L.noCategory;
  catSelect.append(noneOpt);
  for (const c of opts.categories) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.title;
    if (initial?.categoryId === c.id) opt.selected = true;
    catSelect.append(opt);
  }

  const prioSelect = document.createElement('select');
  const prios: Array<[TaskPriority, string]> = [[1, L.priorityLow], [2, L.priorityMid], [3, L.priorityHigh]];
  for (const [v, label] of prios) {
    const opt = document.createElement('option');
    opt.value = String(v);
    opt.textContent = label;
    if ((initial?.priority ?? 2) === v) opt.selected = true;
    prioSelect.append(opt);
  }

  const diffSelect = document.createElement('select');
  for (let v = 1; v <= 5; v++) {
    const opt = document.createElement('option');
    opt.value = String(v);
    opt.textContent = String(v);
    if ((initial?.difficulty ?? 1) === v) opt.selected = true;
    diffSelect.append(opt);
  }

  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.value = initial?.dueAt ? initial.dueAt.slice(0, 10) : '';

  const recSelect = document.createElement('select');
  const recKinds: Array<[string, string]> = [
    ['none', L.recNone], ['daily', L.recDaily], ['weekdays', L.recWeekdays], ['everyNDays', L.recEveryNDays]
  ];
  for (const [v, label] of recKinds) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = label;
    if ((initial?.recurrence?.kind ?? 'none') === v) opt.selected = true;
    recSelect.append(opt);
  }

  const weekdays = new Set<Weekday>(
    initial?.recurrence?.kind === 'weekdays' ? initial.recurrence.days : []
  );
  const everyNDaysInput = document.createElement('input');
  everyNDaysInput.type = 'number';
  everyNDaysInput.min = '1';
  everyNDaysInput.max = '365';
  everyNDaysInput.style.width = '70px';
  everyNDaysInput.value = String(initial?.recurrence?.kind === 'everyNDays' ? initial.recurrence.n : 2);

  const wdRow = el('div', 'form-weekdays');
  wdRow.style.display = 'flex';
  wdRow.style.gap = '4px';
  wdRow.style.flexWrap = 'wrap';
  const wdLabels = [L.wd0, L.wd1, L.wd2, L.wd3, L.wd4, L.wd5, L.wd6];
  for (let d = 0; d <= 6; d++) {
    const wd = d as Weekday;
    const b = button(wdLabels[d], weekdays.has(wd) ? 'act' : '', () => {
      if (weekdays.has(wd)) weekdays.delete(wd);
      else weekdays.add(wd);
      b.className = weekdays.has(wd) ? 'act' : '';
    });
    wdRow.append(b);
  }

  const nRow = line(L.daysCount, everyNDaysInput);

  const syncRecVisibility = (): void => {
    wdRow.style.display = recSelect.value === 'weekdays' ? 'flex' : 'none';
    nRow.style.display = recSelect.value === 'everyNDays' ? 'flex' : 'none';
  };
  recSelect.addEventListener('change', syncRecVisibility);

  const root = el('div', 'task-form');
  root.append(
    line(L.taskPlaceholder, titleInput),
    line(L.description, descInput),
    line(L.category, catSelect),
    line(L.priority, prioSelect),
    line(L.difficulty, diffSelect),
    line(L.dueDate, dateInput),
    line(L.recurrence, recSelect),
    wdRow,
    nRow
  );
  syncRecVisibility();

  const collect = (): TaskDraft => {
    let recurrence: RecurrenceRule | undefined;
    if (recSelect.value === 'daily') recurrence = { kind: 'daily' };
    else if (recSelect.value === 'weekdays') recurrence = { kind: 'weekdays', days: [...weekdays].sort((a, b) => a - b) };
    else if (recSelect.value === 'everyNDays') recurrence = { kind: 'everyNDays', n: Number(everyNDaysInput.value) };
    return {
      title: titleInput.value,
      description: descInput.value.trim() || undefined,
      categoryId: catSelect.value || undefined,
      priority: Number(prioSelect.value) as TaskPriority,
      difficulty: Number(diffSelect.value) as TaskDifficulty,
      dueAt: dateInput.value || undefined,
      recurrence
    };
  };

  return { root, collect };
}
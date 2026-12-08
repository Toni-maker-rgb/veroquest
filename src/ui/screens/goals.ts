import { S, commit } from '../../app/app-state.ts';
import { META } from '../../domain/catalog.ts';
import { dayNow, dateStr } from '../../domain/time.ts';
import { filterGoals, goalDueLabel, goalReward } from '../../domain/goals/goals.ts';
import { habitStreak, last7 } from '../../domain/habits/habits.ts';
import { esc, clamp } from '../../security/validation/validation.ts';
import { ring } from '../components/primitives.ts';
import { getUi, selectedIds } from '../ui-state.ts';
import { L, fmt, lang } from '../i18n.ts';
import type { Goal, GoalFilter, GoalSort } from '../../domain/types.ts';

function fmtDate(d: number, full = false): string {
  const x = new Date(d * 86400000);
  const gen = lang() === 'en'
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const m = x.getUTCMonth();
  const dd = x.getUTCDate();
  const y = x.getUTCFullYear();
  const cy = new Date(dayNow() * 86400000).getUTCFullYear();
  return lang() === 'en' ? gen[m] + ' ' + dd + (full || y !== cy ? ', ' + y : '') : dd + ' ' + gen[m] + (full || y !== cy ? ' ' + y : '');
}

export function renderGoals(): string {
  const s = S();
  const ui = getUi();
  const head =
    '<div class="back-row"><div class="title">🎯 ' + L('Цели', 'Goals') + '</div>' +
    '<button class="btn primary small" data-a="goal-new">＋ ' + L('Новая цель', 'New goal') + '</button></div>';
  const tabs =
    '<div class="tabs"><button class="tab' + (s.prefs.goalsTab === 'goals' ? ' active' : '') + '" data-a="goals-tab" data-tab="goals">' +
    L('Цели', 'Goals') + ' (' + s.goals.length + ')</button>' +
    '<button class="tab' + (s.prefs.goalsTab === 'habits' ? ' active' : '') + '" data-a="goals-tab" data-tab="habits">' +
    L('Привычки', 'Habits') + ' (' + s.habits.length + ')</button></div>';
  if (s.prefs.goalsTab === 'habits') return '<div class="screen">' + head + tabs + renderHabits() + '</div>';

  const filters: Array<[GoalFilter, string]> = [
    ['all', L('Все', 'All')],
    ['active', L('Активные', 'Active')],
    ['done', L('Завершённые', 'Done')],
    ['overdue', L('Просроченные', 'Overdue')]
  ];
  const sorts: Array<[GoalSort, string]> = [
    ['manual', L('Мой порядок', 'My order')],
    ['deadline', L('По дедлайну', 'By deadline')],
    ['progress', L('По прогрессу', 'By progress')],
    ['new', L('Сначала новые', 'Newest first')]
  ];

  const views = ui.views.length
    ? '<div class="chips-row">' +
      ui.views
        .map(
          (v) =>
            '<span class="chip view-chip' + (s.prefs.gFilter === v.filter && s.prefs.gSort === v.sort && ui.gQuery === v.query ? ' active' : '') + '">' +
            '<button class="chip-hit" data-a="view-apply" data-id="' + v.id + '">' + esc(v.name) + '</button>' +
            '<button class="chip-x" data-a="view-del" data-id="' + v.id + '" aria-label="' + L('Удалить вид', 'Delete view') + '">✕</button></span>'
        )
        .join('') +
      '<button class="chip" data-a="view-save">＋ ' + L('Сохранить вид', 'Save view') + '</button></div>'
    : '<div class="chips-row"><button class="chip" data-a="view-save">＋ ' + L('Сохранить вид', 'Save view') + '</button></div>';

  const toolbar =
    '<div class="goals-toolbar"><input class="g-search" id="g-q" name="goal-search" type="search" placeholder="' + L('Найти цель…', 'Find a goal…') + '" value="' + esc(ui.gQuery) + '">' +
    '<div class="g-row">' +
    filters.map(([f, label]) => '<button class="chip' + (s.prefs.gFilter === f ? ' active' : '') + '" data-a="g-filter" data-f="' + f + '">' + label + '</button>').join('') +
    '<select class="g-sort" id="g-sort" name="goal-sort" aria-label="' + L('Сортировка', 'Sort') + '">' +
    sorts.map(([v, label]) => '<option value="' + v + '"' + (s.prefs.gSort === v ? ' selected' : '') + '>' + label + '</option>').join('') +
    '</select>' +
    '<button class="chip' + (ui.bulk ? ' active' : '') + '" data-a="bulk-toggle">☑ ' + L('Выбрать', 'Select') + '</button>' +
    '</div>' + views +
    (s.prefs.gSort === 'manual' ? '<div class="hint">⋮⋮ ' + L('Перетаскивай карточки, чтобы менять порядок', 'Drag cards to reorder') + '</div>' : '') +
    '</div>';

  const sel = selectedIds();
  const bulkBar = ui.bulk
    ? '<div class="card bulk-bar"><span class="bulk-count">' + L('Выбрано: ', 'Selected: ') + sel.length + '</span>' +
      '<button class="btn success small" data-a="bulk-done"' + (sel.length ? '' : ' disabled') + '>✓ ' + L('Завершить', 'Complete') + '</button>' +
      '<button class="btn danger small" data-a="bulk-del"' + (sel.length ? '' : ' disabled') + '>🗑 ' + L('Удалить', 'Delete') + '</button>' +
      '<button class="btn ghost small" data-a="bulk-clear">' + L('Снять', 'Clear') + '</button></div>'
    : '';

  const gs = filterGoals(ui.gQuery, s.prefs.gFilter, s.prefs.gSort);
  let list: string;
  if (!s.goals.length) {
    list =
      '<div class="card empty"><div class="e-ico">🎯</div><div>' + L('Цель — это контракт с собой. Подпиши первый.', 'A goal is a contract with yourself. Sign the first one.') + '</div>' +
      '<button class="btn primary" data-a="goal-new">' + L('Поставить цель', 'Set a goal') + '</button></div>';
  } else if (!gs.length) {
    list = '<div class="card empty" style="padding:22px"><div>' + L('Под фильтр ничего не попало', 'Nothing matches the filter') + '</div></div>';
  } else {
    list = gs
      .map((g) => {
        const pct = Math.round(clamp(g.progress / g.target, 0, 1) * 100);
        const due = goalDueLabel(g);
        const late = g.status === 'active' && g.deadline < dayNow();
        return (
          '<div class="goal-card' + (g.status === 'done' ? ' done' : '') + (late ? ' overdue' : '') + (ui.selected[g.id] ? ' selected' : '') + '" style="--cc:' + META[g.cat].color + '" draggable="true" data-drag="' + g.id + '">' +
          (ui.bulk
            ? '<input type="checkbox" class="cbx" name="goal-select" ' + (ui.selected[g.id] ? 'checked' : '') + ' data-a="bulk-pick" data-id="' + g.id + '" aria-label="' + esc(g.title) + '">'
            : '<span class="drag-handle" aria-hidden="true">⋮⋮</span>') +
          '<button class="g-hit" data-a="goal-open" data-id="' + g.id + '">' +
          '<span class="g-title">' + META[g.cat].icon + ' ' + esc(g.title) + (g.linked ? '<span class="g-linked">⚡ ' + L('авто', 'auto') + '</span>' : '') + '</span>' +
          '<span class="g-bar"><span class="g-fill" style="width:' + pct + '%"></span></span>' +
          '<span class="g-meta"><span class="mono">' + fmt(g.progress) + ' / ' + fmt(g.target) + ' ' + esc(g.unit) + '</span>' +
          '<span class="g-due ' + due.cls + '">' + due.text + '</span></span></button>' +
          '<span class="g-pct">' + pct + '%</span></div>'
        );
      })
      .join('');
  }

  return '<div class="screen">' + head + tabs + toolbar + bulkBar + '<div class="goal-list">' + list + '</div></div>';
}

export function renderHabits(): string {
  const s = S();
  const days = last7();
  const today = dayNow();
  const rows = s.habits
    .map((h) => {
      const cells = days
        .map((d) => {
          const k = dateStr(d);
          return (
            '<button class="h-cell' + (h.history[k] ? ' done' : '') + (d === today ? ' today' : '') + '" data-a="habit-toggle" data-id="' + h.id + '" data-k="' + k + '" aria-label="' + h.name + ' ' + k + '"></button>'
          );
        })
        .join('');
      return (
        '<div class="habit-row"><span class="h-emoji">' + esc(h.emoji) + '</span><span class="habit-name">' + esc(h.name) + '</span>' +
        '<span class="habit-streak">🔥 ' + habitStreak(h) + '</span><div class="habit-cells">' + cells + '</div>' +
        '<button class="btn ghost small" data-a="habit-del" data-id="' + h.id + '" aria-label="' + L('Удалить', 'Delete') + '">✕</button></div>'
      );
    })
    .join('');
  const form =
    '<div class="card set-group"><div class="set-label">' + L('Новая привычка', 'New habit') + '</div><div class="set-row">' +
    '<input class="g-search" id="habit-emoji" name="habit-emoji" placeholder="🎯" maxlength="4" style="max-width:64px;text-align:center">' +
    '<input class="g-search" id="habit-name" name="habit-name" placeholder="' + L('Название привычки', 'Habit name') + '" maxlength="30" style="flex:1">' +
    '</div><button class="btn primary full" data-a="habit-add">＋ ' + L('Добавить', 'Add') + '</button></div>';
  return (
    (rows
      ? '<div style="display:flex;flex-direction:column;gap:8px">' + rows + '</div>'
      : '<div class="card empty" style="padding:24px"><div class="e-ico">🌱</div><div>' + L('Привычки — это ежедневные микро-сделки с собой.', 'Habits are daily micro-trades with yourself.') + '</div></div>') + form
  );
}

export function goalDrawerBody(id: string): { title: string; body: string } | null {
  const g = S().goals.find((x) => x.id === id);
  if (!g) return null;
  const today = dayNow();
  const pct = clamp(g.progress / g.target, 0, 1);
  const late = g.status === 'active' && g.deadline < today;
  const r = goalReward(g);
  const ringHtml =
    '<div class="goal-ring-wrap">' + ring(132, 56, pct, g.status === 'done' ? '#2dd4a0' : META[g.cat].color, 'gr') +
    '<div class="goal-ring-txt"><div class="p" style="color:' + (g.status === 'done' ? 'var(--grn)' : META[g.cat].color) + '">' + Math.round(pct * 100) + '%</div>' +
    '<div class="n">' + fmt(g.progress) + ' / ' + fmt(g.target) + '</div></div></div>';
  const due =
    g.status === 'done'
      ? '<div class="goal-done-line">' + L('🏁 Цель достигнута', '🏁 Goal achieved') + '</div>'
      : late
        ? '<div class="g-due late" style="text-align:center">' + L('просрочено на', 'overdue by') + ' ' + (today - g.deadline) + '</div>'
        : '<div class="muted" style="text-align:center">📅 ' + fmtDate(g.deadline, true) + ' · ' + (g.deadline - today) + ' ' + L('осталось', 'left') + '</div>';
  const controls =
    g.status === 'active'
      ? '<div class="g-progress-btns"><button class="btn ghost" data-a="goal-dec" data-id="' + g.id + '">−1</button>' +
        '<button class="btn success" data-a="goal-inc" data-id="' + g.id + '">＋1</button></div>' +
        '<div class="g-custom"><input type="number" id="goal-custom" name="goal-step" min="1" placeholder="' + L('Свой шаг, напр. 25', 'Custom step, e.g. 25') + '">' +
        '<button class="btn primary" data-a="goal-apply" data-id="' + g.id + '">' + L('Внести', 'Log') + '</button></div>' +
        (late ? '<button class="btn gold full" data-a="goal-extend" data-id="' + g.id + '">⏳ ' + L('+7 дней', '+7 days') + '</button>' : '')
      : '';
  const meta =
    '<div class="card set-group" style="font-size:12px">' +
    '<div class="kv"><span class="k">' + L('Сфера', 'Area') + '</span><span class="v">' + META[g.cat].icon + ' ' + (lang() === 'en' ? META[g.cat].en : META[g.cat].ru) + '</span></div>' +
    '<div class="kv"><span class="k">' + L('Единица', 'Unit') + '</span><span class="v">' + esc(g.unit) + '</span></div>' +
    (g.linked ? '<div class="kv"><span class="k">' + L('Автопрогресс', 'Auto-progress') + '</span><span class="v" style="color:var(--cyn)">+1 / ' + L('задание', 'task') + '</span></div>' : '') +
    '<div class="kv"><span class="k">' + L('Награда', 'Reward') + '</span><span class="v" style="color:var(--amb)">+' + r.xp + ' XP · +' + r.coins + ' 🪙 · 📈+30</span></div></div>';
  const order =
    '<div class="set-row"><button class="btn ghost small" data-a="goal-up" data-id="' + g.id + '">↑ ' + L('Выше', 'Up') + '</button>' +
    '<button class="btn ghost small" data-a="goal-down" data-id="' + g.id + '">↓ ' + L('Ниже', 'Down') + '</button></div>';
  const actions =
    '<div class="modal-actions"><button class="btn ghost" data-a="goal-edit" data-id="' + g.id + '">✎ ' + L('Изменить', 'Edit') + '</button>' +
    '<button class="btn danger" data-a="goal-del" data-id="' + g.id + '">🗑 ' + L('Удалить', 'Delete') + '</button></div>';
  return { title: META[g.cat].icon + ' ' + esc(g.title), body: ringHtml + due + controls + meta + order + actions };
}

export function toggleBulk(): void {
  const ui = getUi();
  ui.bulk = !ui.bulk;
  ui.selected = {};
  commit();
}

export function goalFilterList(): GoalFilter[] {
  return ['all', 'active', 'done', 'overdue'];
}

export function currentGoals(): Goal[] {
  const s = S();
  const ui = getUi();
  return filterGoals(ui.gQuery, s.prefs.gFilter, s.prefs.gSort);
}
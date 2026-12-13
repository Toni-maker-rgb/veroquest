import { APP_CONFIG } from './app/config';
import { createDB, type VeroquestDB } from './infrastructure/database/db';
import { buildDashboard } from './application/queries/dashboard-query';
import { TaskService } from './application/task/task-service';
import { ProfileService } from './application/profile/profile-service';
import { escapeHtml } from './shared/utils/escape';
import {
  formatIndexValue, formatLevelBar, formatStreak,
  habitBadges, taskBadges, truncateTitle
} from './features/dashboard/format';
import type { DashboardView } from './application/queries/types';

const db: VeroquestDB = createDB();

let idCounter = 0;
function newId(): string {
  return 'ui-' + Date.now().toString(36) + '-' + (idCounter++).toString(36);
}

const taskService = new TaskService({ db, nowISO: () => new Date().toISOString(), newId });
const profileService = new ProfileService({ db, nowISO: () => new Date().toISOString(), newId });

const root = document.getElementById('app');

function badgeClass(label: string): string {
  if (label === 'выполнено') return 'badge done';
  if (label === 'просрочено') return 'badge overdue';
  if (label === 'сегодня') return 'badge today';
  return 'badge';
}

function renderBadges(labels: string[]): string {
  return labels.map((b) => '<span class="' + badgeClass(b) + '">' + escapeHtml(b) + '</span>').join('');
}

function render(view: DashboardView): void {
  if (!root) return;
  const pct = view.level.progressPercent;
  const taskItems = view.tasks.map((t) => {
    const badges = taskBadges(t);
    const btn = t.doneToday
      ? ''
      : '<button data-complete="' + escapeHtml(t.id) + '">✓</button>';
    return '<li class="' + (t.doneToday ? 'done' : '') + '">' +
      '<span class="title">' + escapeHtml(truncateTitle(t.title)) + '</span>' +
      renderBadges(badges) +
      btn +
      '</li>';
  }).join('');

  const habitItems = view.habits.map((h) => {
    const badges = habitBadges(h);
    const btn = h.doneToday
      ? ''
      : '<button data-habit="' + escapeHtml(h.id) + '" disabled>✓</button>';
    return '<li class="' + (h.doneToday ? 'done' : '') + '">' +
      '<span class="title">' + escapeHtml(truncateTitle(h.title)) + '</span>' +
      renderBadges(badges) +
      btn +
      '</li>';
  }).join('');

  root.innerHTML =
    '<header>' +
      '<h1>' + escapeHtml(view.profileName) + '</h1>' +
      '<span style="font-size:0.75rem;color:var(--muted)">v' + escapeHtml(APP_CONFIG.version) + '</span>' +
    '</header>' +
    '<div class="stats">' +
      '<span>' + escapeHtml(formatLevelBar(view.level)) + '</span>' +
      '<span>' + escapeHtml(formatStreak(view.streak)) + '</span>' +
      '<span>' + escapeHtml(formatIndexValue(view.indexValue)) + '</span>' +
      '<span>' + escapeHtml(view.localDate) + '</span>' +
    '</div>' +
    '<div class="bar-wrap"><div class="bar" style="width:' + pct + '%"></div></div>' +

    '<h2>Задачи (' + view.totals.tasksActive + ' активных)</h2>' +
    (taskItems
      ? '<ul>' + taskItems + '</ul>'
      : '<p class="empty">Нет задач. Добавьте первую ниже.</p>') +
    '<div class="add-row">' +
      '<input id="new-task-title" type="text" placeholder="Название задачи" maxlength="200">' +
      '<button id="add-task">Добавить</button>' +
    '</div>' +

    '<h2>Привычки (' + view.totals.habitsDoneToday + '/' + view.totals.habitsScheduled + ' сегодня)</h2>' +
    (habitItems
      ? '<ul>' + habitItems + '</ul>'
      : '<p class="empty">Привычки появятся в следующих пакетах.</p>');
}

async function ensureProfile(): Promise<string> {
  const active = await profileService.getActiveProfileId();
  if (active) return active;
  const all = await profileService.list();
  if (all.length > 0) {
    await profileService.switch(all[0].id);
    return all[0].id;
  }
  const p = await profileService.create('Герой');
  return p.id;
}

async function refresh(profileId: string): Promise<void> {
  if (!root) return;
  try {
    const view = await buildDashboard(db, profileId, new Date().toISOString());
    render(view);
  } catch (err) {
    root.innerHTML = '<div class="error">Ошибка загрузки: ' + escapeHtml(String(err)) + '</div>';
  }
}

async function boot(): Promise<void> {
  if (!root) return;
  try {
    const profileId = await ensureProfile();
    await refresh(profileId);

    root.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const taskId = target.getAttribute('data-complete');
      if (taskId) {
        taskService.complete(taskId).then(() => refresh(profileId));
      }
    });

    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target as HTMLElement).id === 'new-task-title') {
        addTask(profileId);
      }
    });

    root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'add-task') {
        addTask(profileId);
      }
    });
  } catch (err) {
    root.innerHTML = '<div class="error">Не удалось запустить приложение: ' + escapeHtml(String(err)) + '</div>';
  }
}

function addTask(profileId: string): void {
  const input = document.getElementById('new-task-title') as HTMLInputElement | null;
  if (!input) return;
  const title = input.value.trim();
  if (!title) return;
  taskService.create(profileId, { title, difficulty: 1 }).then(() => refresh(profileId));
}

boot();
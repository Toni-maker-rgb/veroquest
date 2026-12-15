import fs from 'node:fs';
import path from 'node:path';

const files = {
'src/app/bootstrap.ts': `import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { GoalService } from '../application/goal/goal-service';
import { QuestService } from '../application/quest/quest-service';
import { MediaService } from '../application/media/media-service';
import { CalendarService } from '../application/calendar/calendar-service';
import { PomodoroService } from '../application/pomodoro/pomodoro-service';
import { L } from '../features/ui/labels';

export interface AppContext {
  db: VeroquestDB;
  profileId: string;
  profiles: ProfileService;
  tasks: TaskService;
  habits: HabitService;
  goals: GoalService;
  quests: QuestService;
  media: MediaService;
  calendar: CalendarService;
  pomodoro: PomodoroService;
  nowISO: () => string;
  newId: () => string;
}

let ctx: AppContext | null = null;
let counter = 0;

const nowISO = (): string => new Date().toISOString();
const newId = (): string => 'ui-' + Date.now().toString(36) + '-' + (counter++).toString(36);

export async function bootstrap(): Promise<AppContext> {
  if (ctx) return ctx;
  const db = createDB();
  const profiles = new ProfileService({ db, nowISO, newId });
  const tasks = new TaskService({ db, nowISO, newId });
  const habits = new HabitService({ db, nowISO, newId });
  const goals = new GoalService({ db, nowISO, newId });
  const quests = new QuestService({ db, nowISO, newId });
  const media = new MediaService({ db, nowISO, newId });
  const calendar = new CalendarService({ db, nowISO });
  const pomodoro = new PomodoroService({ db, nowISO, newId });

  let profileId = await profiles.getActiveProfileId();
  if (!profileId || !(await db.profiles.get(profileId))) {
    const usable = (await profiles.list()).filter((p) => !p.archivedAt);
    if (usable.length > 0) {
      profileId = usable[0].id;
      await profiles.switch(profileId);
    } else {
      profileId = (await profiles.create(L.hero)).id;
    }
  }

  ctx = { db, profileId, profiles, tasks, habits, goals, quests, media, calendar, pomodoro, nowISO, newId };
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
`,

'src/features/ui/pomodoro.css': `.pomodoro-widget {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 20px;
}
.pomodoro-widget h3 {
  font-size: 0.9rem;
  margin: 0 0 12px;
  color: var(--muted);
}
.pomodoro-widget .timer-display {
  font-size: 2.5rem;
  font-weight: 700;
  text-align: center;
  margin: 12px 0;
  font-variant-numeric: tabular-nums;
}
.pomodoro-widget .timer-bar {
  background: var(--border);
  border-radius: 4px;
  height: 6px;
  overflow: hidden;
  margin: 8px 0 12px;
}
.pomodoro-widget .timer-bar-fill {
  background: var(--accent);
  height: 100%;
  transition: width 0.3s;
}
.pomodoro-widget .mode-label {
  text-align: center;
  font-size: 0.82rem;
  color: var(--muted);
  margin-bottom: 12px;
}
.pomodoro-widget .controls {
  display: flex;
  gap: 8px;
  justify-content: center;
  flex-wrap: wrap;
}
.pomodoro-widget .stats {
  display: flex;
  gap: 12px;
  justify-content: center;
  margin-top: 12px;
  font-size: 0.78rem;
  color: var(--muted);
}
`,

'src/features/ui/labels.ts': `export const L = {
  hero: '\\u0413\\u0435\\u0440\\u043E\\u0439',
  tasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0438',
  habits: '\\u041F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goals: '\\u0426\\u0435\\u043B\\u0438',
  calendar: '\\u041A\\u0430\\u043B\\u0435\\u043D\\u0434\\u0430\\u0440\\u044C',
  quests: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u044B',
  journal: '\\u0414\\u043D\\u0435\\u0432\\u043D\\u0438\\u043A',
  add: '\\u0414\\u043E\\u0431\\u0430\\u0432\\u0438\\u0442\\u044C',
  save: '\\u0421\\u043E\\u0445\\u0440\\u0430\\u043D\\u0438\\u0442\\u044C',
  edit: '\\u0420\\u0435\\u0434\\u0430\\u043A\\u0442\\u0438\\u0440\\u043E\\u0432\\u0430\\u0442\\u044C',
  archive: '\\u0410\\u0440\\u0445\\u0438\\u0432',
  cancel: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0430',
  delete: '\\u0423\\u0434\\u0430\\u043B\\u0438\\u0442\\u044C',
  upload: '\\u0417\\u0430\\u0433\\u0440\\u0443\\u0437\\u0438\\u0442\\u044C',
  remove: '\\u0423\\u0431\\u0440\\u0430\\u0442\\u044C',
  search: '\\u041F\\u043E\\u0438\\u0441\\u043A',
  complete: '\\u0412\\u044B\\u043F\\u043E\\u043B\\u043D\\u0438\\u0442\\u044C',
  undo: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  start: '\\u041D\\u0430\\u0447\\u0430\\u0442\\u044C',
  cancelQuest: '\\u041E\\u0442\\u043C\\u0435\\u043D\\u0438\\u0442\\u044C',
  plus: '+',
  minus: '\\u2212',
  taskPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0437\\u0430\\u0434\\u0430\\u0447\\u0438',
  habitPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u043A\\u0438',
  goalPlaceholder: '\\u041D\\u0430\\u0437\\u0432\\u0430\\u043D\\u0438\\u0435 \\u0446\\u0435\\u043B\\u0438',
  searchPlaceholder: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0438...',
  entryPlaceholder: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0438...',
  titlePlaceholder: '\\u0417\\u0430\\u0433\\u043E\\u043B\\u043E\\u0432\\u043E\\u043A (\\u043D\\u0435\\u043E\\u0431\\u044F\\u0437\\u0430\\u0442\\u0435\\u043B\\u044C\\u043D\\u043E)',
  noTasks: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u0434\\u0430\\u0447',
  noHabits: '\\u041D\\u0435\\u0442 \\u043F\\u0440\\u0438\\u0432\\u044B\\u0447\\u0435\\u043A',
  noGoals: '\\u041D\\u0435\\u0442 \\u0446\\u0435\\u043B\\u0435\\u0439',
  noQuests: '\\u041D\\u0435\\u0442 \\u043A\\u0432\\u0435\\u0441\\u0442\\u043E\\u0432',
  noEntries: '\\u041D\\u0435\\u0442 \\u0437\\u0430\\u043F\\u0438\\u0441\\u0435\\u0439',
  noFiles: '\\u041D\\u0435\\u0442 \\u0444\\u0430\\u0439\\u043B\\u043E\\u0432',
  loadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438',
  uploadError: '\\u041E\\u0448\\u0438\\u0431\\u043A\\u0430 \\u0437\\u0430\\u0433\\u0440\\u0443\\u0437\\u043A\\u0438 \\u0444\\u0430\\u0439\\u043B\\u0430',
  uploadRejected: '\\u0424\\u0430\\u0439\\u043B \\u043E\\u0442\\u043A\\u043B\\u043E\\u043D\\u0451\\u043D',
  emptyRequired: '\\u0422\\u0435\\u043A\\u0441\\u0442 \\u043D\\u0435 \\u0434\\u043E\\u043B\\u0436\\u0435\\u043D \\u0431\\u044B\\u0442\\u044C \\u043F\\u0443\\u0441\\u0442\\u044B\\u043C',
  active: '\\u0430\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0445',
  streak: '\\u0441\\u0435\\u0440\\u0438\\u044F',
  overdue: '\\u043F\\u0440\\u043E\\u0441\\u0440\\u043E\\u0447\\u0435\\u043D\\u043E',
  archived: '\\u0430\\u0440\\u0445\\u0438\\u0432',
  fromTemplate: '\\u0418\\u0437 \\u0448\\u0430\\u0431\\u043B\\u043E\\u043D\\u0430',
  available: '\\u0414\\u043E\\u0441\\u0442\\u0443\\u043F\\u043D\\u044B\\u0435',
  activeTitle: '\\u0410\\u043A\\u0442\\u0438\\u0432\\u043D\\u044B\\u0435',
  historyTitle: '\\u0418\\u0441\\u0442\\u043E\\u0440\\u0438\\u044F',
  linkTo: '\\u041F\\u0440\\u0438\\u0432\\u044F\\u0437\\u0430\\u0442\\u044C \\u043A',
  linkedTasks: '\\u0417\\u0430\\u0434\\u0430\\u0447\\u0430\\u043C',
  linkedGoals: '\\u0426\\u0435\\u043B\\u044F\\u043C',
  linkedQuests: '\\u041A\\u0432\\u0435\\u0441\\u0442\\u0430\\u043C',
  pomodoro: '\\u0422\\u0430\\u0439\\u043C\\u0435\\u0440 \\u0444\\u043E\\u043A\\u0443\\u0441\\u0430',
  pomodoroFocus: '\\u0424\\u043E\\u043A\\u0443\\u0441',
  pomodoroShortBreak: '\\u041A\\u043E\\u0440\\u043E\\u0442\\u043A\\u0438\\u0439 \\u043F\\u0435\\u0440\\u0435\\u0440\\u044B\\u0432',
  pomodoroLongBreak: '\\u0414\\u043B\\u0438\\u043D\\u043D\\u044B\\u0439 \\u043F\\u0435\\u0440\\u0435\\u0440\\u044B\\u0432',
  pomodoroStart: '\\u041D\\u0430\\u0447\\u0430\\u0442\\u044C \\u0444\\u043E\\u043A\\u0443\\u0441',
  pomodoroStop: '\\u041E\\u0441\\u0442\\u0430\\u043D\\u043E\\u0432\\u0438\\u0442\\u044C',
  pomodoroComplete: '\\u0417\\u0430\\u0432\\u0435\\u0440\\u0448\\u0438\\u0442\\u044C',
  pomodoroSessions: '\\u0441\\u0435\\u0441\\u0441\\u0438\\u0439',
  pomodoroMinutes: '\\u043C\\u0438\\u043D\\u0443\\u0442'
};
`,

'src/pages/DashboardPage.ts': `import type { AppContext } from '../app/bootstrap';
import { buildDashboard } from '../application/queries/dashboard-query';
import { formatIndexValue, formatLevelBar, formatStreak, habitBadges, taskBadges, truncateTitle } from '../features/dashboard/format';
import { badge, badgeKind, button, clear, el, showError } from '../features/ui/dom';
import { L } from '../features/ui/labels';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function playBeep(): void {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 800;
    gain.gain.value = 0.3;
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 200);
  } catch {
    /* ignore audio errors */
  }
}

async function renderPomodoroWidget(
  container: HTMLElement, ctx: AppContext, rerender: () => void
): Promise<void> {
  const widget = el('div', 'pomodoro-widget');
  widget.append(el('h3', undefined, L.pomodoro));

  const active = await ctx.pomodoro.getActive(ctx.profileId);
  const timer = await ctx.pomodoro.getTimer(ctx.profileId);
  const stats = await ctx.pomodoro.stats(ctx.profileId);

  if (active && timer) {
    const modeLabel = active.mode === 'focus'
      ? L.pomodoroFocus
      : active.mode === 'short-break'
      ? L.pomodoroShortBreak
      : L.pomodoroLongBreak;

    widget.append(el('div', 'mode-label', modeLabel));

    const timeDisplay = el('div', 'timer-display', formatTime(timer.remaining));
    widget.append(timeDisplay);

    const barWrap = el('div', 'timer-bar');
    const barFill = el('div', 'timer-bar-fill');
    barFill.style.width = timer.progressPercent + '%';
    barWrap.append(barFill);
    widget.append(barWrap);

    const controls = el('div', 'controls');

    if (timer.running) {
      controls.append(button(L.pomodoroStop, 'act', () => {
        void ctx.pomodoro.interrupt(ctx.profileId).then(rerender);
      }));
    } else {
      controls.append(button(L.pomodoroComplete, 'act', () => {
        void ctx.pomodoro.complete(ctx.profileId).then(() => {
          playBeep();
          rerender();
        });
      }));
    }

    widget.append(controls);

    const interval = setInterval(async () => {
      const freshTimer = await ctx.pomodoro.getTimer(ctx.profileId);
      if (!freshTimer) {
        clearInterval(interval);
        return;
      }
      timeDisplay.textContent = formatTime(freshTimer.remaining);
      barFill.style.width = freshTimer.progressPercent + '%';

      if (freshTimer.remaining === 0) {
        clearInterval(interval);
        playBeep();
        await ctx.pomodoro.tick(ctx.profileId);
        rerender();
      }
    }, 1000);
  } else {
    widget.append(el('div', 'mode-label', L.pomodoroFocus));
    widget.append(el('div', 'timer-display', '25:00'));

    const barWrap = el('div', 'timer-bar');
    const barFill = el('div', 'timer-bar-fill');
    barFill.style.width = '0%';
    barWrap.append(barFill);
    widget.append(barWrap);

    const controls = el('div', 'controls');
    controls.append(button(L.pomodoroStart, 'act', () => {
      void ctx.pomodoro.start(ctx.profileId, 'focus').then(rerender);
    }));
    widget.append(controls);
  }

  const statsRow = el('div', 'stats');
  statsRow.append(
    el('span', undefined, L.pomodoroSessions + ': ' + stats.sessions),
    el('span', undefined, L.pomodoroMinutes + ': ' + stats.minutes)
  );
  widget.append(statsRow);

  container.append(widget);
}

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

    await renderPomodoroWidget(container, ctx, rerender);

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
`,

'src/main.ts': `import './features/ui/ui.css';
import './features/ui/journal.css';
import './features/ui/calendar.css';
import './features/ui/pomodoro.css';
import { bootstrap, type AppContext } from './app/bootstrap';
import { getCurrentRoute } from './router';
import { renderNavBar } from './components/NavBar';
import { renderDashboardPage } from './pages/DashboardPage';
import { renderTasksPage } from './pages/TasksPage';
import { renderHabitsPage } from './pages/HabitsPage';
import { renderGoalsPage } from './pages/GoalsPage';
import { renderCalendarPage } from './pages/CalendarPage';
import { renderQuestsPage } from './pages/QuestsPage';
import { renderJournalPage } from './pages/JournalPage';
import { clear, el, showError } from './features/ui/dom';
import { L } from './features/ui/labels';

async function renderApp(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;
  clear(app);

  let ctx: AppContext;
  try {
    ctx = await bootstrap();
  } catch (err) {
    showError(app, L.loadError, err);
    return;
  }

  const nav = el('div');
  nav.id = 'navbar';
  const page = el('div');
  page.id = 'page';
  app.append(nav, page);

  renderNavBar(nav);
  const route = getCurrentRoute();
  document.title = 'Veroquest - ' + route.title;

  const rerender = (): void => { void renderApp(); };

  switch (route.name) {
    case 'tasks':
      await renderTasksPage(page, ctx, rerender);
      break;
    case 'habits':
      await renderHabitsPage(page, ctx, rerender);
      break;
    case 'goals':
      await renderGoalsPage(page, ctx, rerender);
      break;
    case 'quests':
      await renderQuestsPage(page, ctx, rerender);
      break;
    case 'journal':
      await renderJournalPage(page, ctx, rerender);
      break;
    case 'calendar':
      await renderCalendarPage(page, ctx, rerender);
      break;
    default:
      await renderDashboardPage(page, ctx, rerender);
  }
}

window.addEventListener('popstate', () => { void renderApp(); });
void renderApp();
`
};

for (const [rel, content] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(rel), { recursive: true });
  fs.writeFileSync(rel, content, 'utf8');
  console.log('WRITE ' + rel);
}
console.log('PomodoroWidget created (5 files, ASCII-only).');
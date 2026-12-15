import type { AppContext } from '../app/bootstrap';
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

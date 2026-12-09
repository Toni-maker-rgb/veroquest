import { S } from '../../app/app-state.ts';
import { META, STARS, TASK_INDEX } from '../../domain/catalog.ts';
import { dayNow, fmtTime } from '../../domain/time.ts';
import type { CategoryId, TaskDef } from '../../domain/types.ts';
import { todayTasks, taskName, isDone } from '../../domain/tasks/tasks.ts';
import { catStreak, dayWord } from '../../domain/streaks/streaks.ts';
import { esc, clamp } from '../../security/validation/validation.ts';
import { sectionTitle, empty } from '../components/primitives.ts';
import { L, fmt, lang } from '../i18n.ts';
import { href } from '../../app/router.ts';

export function renderCategory(cat: CategoryId): string {
  const s = S();
  const c = s.cats[cat];
  const list = todayTasks(cat);
  const head =
    '<div class="back-row"><a class="btn icon" href="' + href({ screen: 'today' }) + '" aria-label="' + L('Назад', 'Back') + '">←</a>' +
    '<div class="title">' + META[cat].icon + ' ' + (lang() === 'en' ? META[cat].en : META[cat].ru) + '</div>' +
    '<span class="pill coin">🪙 ' + fmt(s.coins) + '</span></div>';
  const prog =
    '<div class="card"><div class="xp-line" style="margin:0 0 7px"><span>' + L('Прогресс до монеты', 'Progress to coin') + '</span>' +
    '<span class="mono">' + c.cp + '/10 CP → 1 🪙</span></div>' +
    '<div class="bar"><div class="bar-fill" style="width:' + c.cp * 10 + '%;background:linear-gradient(90deg,' + META[cat].color + ',#fff)"></div></div>' +
    '<div class="cat-meta" style="margin-top:8px"><span>🔥 ' + L('серия', 'streak') + ': ' + catStreak(c) + ' ' + dayWord(catStreak(c)) + '</span><span>✅ ' + c.done + '</span></div></div>';
  const cards = list.length ? list.map((x) => taskCard(x, cat)).join('') : empty('🔒', L('Нет доступных заданий — повышай уровень', 'No tasks available — level up'));
  const rr =
    '<button class="btn ghost full" data-a="reroll" data-cat="' + cat + '"' + (s.coins < 2 ? ' disabled' : '') + '>🎲 ' + L('Обновить набор (2 🪙)', 'Reroll tasks (2 🪙)') + '</button>';
  return '<div class="screen">' + head + prog + sectionTitle(L('Задания дня', 'Today’s tasks'), String(list.length)) + cards + rr + '</div>';
}

function fmtDur(sec: number): string {
  if (sec < 3600) return Math.round(sec / 60) + L('м', 'm');
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return m > 0 ? h + L('ч', 'h') + ' ' + m + L('м', 'm') : h + L('ч', 'h');
}

export function taskCard(x: TaskDef, cat: CategoryId): string {
  const s = S();
  const locked = s.level < x.min;
  const done = isDone(x);
  const ch = s.active[x.id];
  const cd = s.cooldown[x.id];
  const now = Date.now();
  const isQ = s.quest && s.quest.id === x.id && s.quest.day === dayNow() && !s.quest.done;
  let cls = '';
  let timer = '';
  let btn = '';
  let hint = '';
  if (locked) {
    cls = ' locked';
    btn = '<button class="btn ghost small" disabled>🔒 ' + L('Ур.', 'Lv.') + ' ' + x.min + '</button>';
  } else if (done) {
    cls = ' done';
    btn = '<button class="btn ghost small" disabled>✓ ' + L('Готово', 'Done') + '</button>';
  } else if (ch) {
    cls = ' active';
    const rem = ch.deadline - now;
    const tot = ch.deadline - ch.start;
    const pct = clamp((rem / tot) * 100, 0, 100);
    const urg = rem < 60000;
    timer =
      '<div class="timer"><div class="timer-row"><span>⏱</span><span class="timer-text' + (urg ? ' urgent' : '') + '" data-timer="' + x.id + '">' + fmtTime(rem) + '</span>' +
      '<span class="timer-hint">/ ' + fmtDur(tot / 1000) + '</span></div>' +
      '<div class="timer-bar"><div class="tb-fill' + (urg ? ' urgent' : '') + '" data-bar="' + x.id + '" style="width:' + pct + '%"></div></div></div>';
    btn =
      '<button class="btn success small" data-a="finish" data-cat="' + cat + '" data-id="' + x.id + '">' + L('✓ Завершить', '✓ Complete') + '</button>' +
      '<button class="btn ghost small" data-a="abort" data-id="' + x.id + '" aria-label="' + L('Отменить', 'Cancel') + '">✕</button>';
  } else if (cd && cd > now) {
    cls = ' failed';
    btn = '<button class="btn ghost small" disabled>⏳</button>';
    hint = '<div class="fail-hint">' + L('Повтор через', 'Retry in') + ' ' + fmtTime(cd - now) + '</div>';
  } else {
    btn = '<button class="btn primary small" data-a="accept" data-cat="' + cat + '" data-id="' + x.id + '">▶ ' + L('Принять', 'Accept') + ' (' + fmtDur(x.time) + ')</button>';
  }
  return (
    '<div class="task' + cls + '"><div class="t-head"><span class="stars">' + STARS[x.diff] + '</span>' +
    '<span class="t-name">' + esc(taskName(x)) + (isQ ? ' ✨' : '') + '</span></div>' + timer +
    '<div class="t-bottom"><span class="t-reward">+' + x.cp + ' CP · +' + x.xp + ' XP · <b>📈+' + x.asset + '</b></span>' + btn + '</div>' + hint + '</div>'
  );
}

export function taskById(id: string): TaskDef | undefined {
  return TASK_INDEX[id];
}
import { S } from '../../app/app-state.ts';
import { CATS, META, MISS_PCT, FAIL_PCT, BREAK_PCT } from '../../domain/catalog.ts';
import { deltaToday, drawdown } from '../../domain/assets/assets.ts';
import { totalTasks } from '../../domain/progression/stats.ts';
import { dayNow, clock } from '../../domain/time.ts';
import { esc } from '../../security/validation/validation.ts';
import { sectionTitle } from '../components/primitives.ts';
import { getUi } from '../ui-state.ts';
import { L, fmt, lang, locale } from '../i18n.ts';

function fmtDate(d: number, full = false): string {
  const x = new Date(d * 86400000);
  const m = x.getUTCMonth();
  const dd = x.getUTCDate();
  const y = x.getUTCFullYear();
  const cy = new Date(dayNow() * 86400000).getUTCFullYear();
  const gen = lang() === 'en'
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return lang() === 'en' ? gen[m] + ' ' + dd + (full || y !== cy ? ', ' + y : '') : dd + ' ' + gen[m] + (full || y !== cy ? ' ' + y : '');
}

export function renderAssets(): string {
  const s = S();
  const ui = getUi();
  const d = deltaToday();
  const dCls = d >= 0 ? 'up' : 'down';
  const dd = drawdown();

  const head =
    '<div class="back-row"><div class="title">📊 ' + L('Активы себя', 'Your assets') + '</div><div class="range-chips">' +
    [14, 30, 90].map((n) => '<button class="chip' + (s.prefs.range === n ? ' active' : '') + '" data-a="range" data-n="' + n + '">' + n + L('д', 'd') + '</button>').join('') +
    '</div></div>';

  const hero =
    '<div class="card index-hero"><div class="idx-label">' + L('Индекс себя', 'Self index') + ' · ' + L('живой график твоих действий', 'a live chart of your actions') + '</div>' +
    '<div class="idx-top"><div class="idx-value">' + fmt(s.asset.value) + '</div>' +
    '<div class="idx-delta ' + dCls + '">' + (d >= 0 ? '▲ +' : '▼ ') + d.toFixed(1) + '% <span class="idx-today">' + L('сегодня', 'today') + '</span></div></div>' +
    '<div class="idx-stats">' +
    '<div class="idx-stat"><div class="l">' + L('Пик', 'Peak') + '</div><div class="v" style="color:var(--amb)">' + fmt(s.asset.peak) + '</div></div>' +
    '<div class="idx-stat"><div class="l">' + L('Просадка', 'Drawdown') + '</div><div class="v ' + (dd < 0 ? 'down' : 'up') + '">' + dd.toFixed(1) + '%</div></div>' +
    '<div class="idx-stat"><div class="l">' + L('Заданий', 'Tasks') + '</div><div class="v">' + totalTasks(s) + '</div></div></div></div>';

  const chart =
    '<div class="card chart-card"><div class="chart-box"><canvas id="chart-index"></canvas></div>' +
    '<div class="legend"><span><span class="leg-dot" style="background:var(--grn)"></span>' + L('рост', 'growth') + '</span>' +
    '<span><span class="leg-dot" style="background:var(--red)"></span>' + L('падение', 'drop') + '</span>' +
    '<span>📉 ' + L('пропущенный день', 'missed day') + '</span>' +
    '<button class="chip" style="margin-left:auto" data-a="how-toggle">' + L('Как считается индекс?', 'How is the index calculated?') + '</button></div>' +
    (ui.assetsHow
      ? '<div class="how">' +
        L(
          'Выполненное задание <b>добавляет очки</b>. Пропущенный день — <em>−' + MISS_PCT + '%</em>, проваленный вызов — <em>−' + FAIL_PCT + '%</em>, разрыв серии — <em>−' + BREAK_PCT + '%</em>. Это не деньги — это отражение твоих действий.',
          'A completed task <b>adds points</b>. A missed day — <em>−' + MISS_PCT + '%</em>, a failed challenge — <em>−' + FAIL_PCT + '%</em>, a broken streak — <em>−' + BREAK_PCT + '%</em>. Not money — a reflection of your actions.'
        ) +
        '</div>'
      : '') +
    '<div class="mirror-line">' + L('🪞 Этот график нельзя обмануть — он просто отражает тебя.', '🪞 You cannot fake this chart — it simply reflects you.') + '</div></div>';

  const total = CATS.reduce((a, c) => a + s.cats[c].done, 0);
  const legend = CATS.map(
    (c) =>
      '<span><span class="leg-dot" style="background:' + META[c].color + '"></span>' + META[c].icon + ' ' +
      (lang() === 'en' ? META[c].en : META[c].ru) + ' <b class="mono">' + s.cats[c].done + '</b> (' +
      (total ? Math.round((s.cats[c].done / total) * 100) : 0) + '%)</span>'
  ).join('');

  const halves =
    '<div class="halves"><div class="card chart-card"><div class="set-label">' + L('Портфель категорий', 'Category portfolio') + '</div>' +
    '<div class="chart-box small"><canvas id="chart-cats"></canvas></div><div class="legend">' + legend + '</div></div>' +
    '<div class="card chart-card"><div class="set-label">' + L('Активность за 7 дней', 'Last 7 days activity') + '</div>' +
    '<div class="chart-box small"><canvas id="chart-week"></canvas></div>' +
    '<div class="legend"><span><span class="leg-dot" style="background:var(--amb)"></span>' + L('сегодня', 'today') + '</span>' +
    '<span><span class="leg-dot" style="background:var(--ind)"></span>' + L('прошлые дни', 'past days') + '</span></div></div></div>';

  const rows = s.asset.feed.slice(0, 12).map((f) => {
    const down = f.kind === 'crash' || f.kind === 'fail' || f.kind === 'break' || f.kind === 'tamper';
    const label =
      f.kind === 'crash'
        ? L('Пропущенный день', 'Missed day')
        : f.kind === 'fail'
          ? L('Провален вызов', 'Challenge failed') + (f.label ? ': ' + f.label : '')
          : f.kind === 'break'
            ? L('Разрыв серии', 'Streak broken')
            : f.kind === 'tamper'
              ? L('Вмешательство в данные', 'Data tampering')
              : f.kind === 'goal'
                ? L('Цель достигнута', 'Goal achieved') + ': ' + f.label
                : f.kind === 'focus'
                  ? L('Фокус-сессия', 'Focus session')
                  : f.label;
    const ico = f.kind === 'crash' ? '📉' : f.kind === 'fail' ? '⏱' : f.kind === 'break' ? '💔' : f.kind === 'tamper' ? '🛑' : f.kind === 'goal' ? '🏁' : f.kind === 'focus' ? '🧠' : '📈';
    const val = down ? '−' + f.pct + '%' : '+' + f.points;
    const time = f.d === dayNow() ? clock(f.ts, lang()) : fmtDate(f.d);
    return (
      '<div class="feed-row ' + (down ? 'down' : 'up') + '"><span class="feed-ico">' + ico + '</span>' +
      '<span class="feed-label">' + esc(label) + '</span><span class="feed-time">' + time + '</span>' +
      '<span class="feed-val ' + (down ? 'down' : 'up') + '">' + val + '</span></div>'
    );
  }).join('');

  const feed =
    sectionTitle(L('Лента событий', 'Event feed')) +
    '<div class="feed">' + (rows || '<div class="card empty" style="padding:22px"><div>' + L('Пока пусто. Сделай первое задание — индекс начнёт расти.', 'Empty yet. Complete your first task — the index will start to grow.') + '</div></div>') + '</div>';

  return '<div class="screen">' + head + '<div class="screen-sub">' + L('Каждое действие — сделка с будущим собой', 'Every action is a trade with your future self') + '</div>' + hero + chart + halves + feed + '</div>';
}

export function assetsLocale(): string {
  return locale();
}
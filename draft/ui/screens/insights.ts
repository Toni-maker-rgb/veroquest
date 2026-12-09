import { S } from '../../app/app-state.ts';
import { META } from '../../domain/catalog.ts';
import { computeInsights } from '../../features/insights/insights.ts';
import { isPro } from '../../security/licensing/licensing.ts';
import { sectionTitle } from '../components/primitives.ts';
import { getUi } from '../ui-state.ts';
import { L, fmt, lang } from '../i18n.ts';

function bar(pctVal: number, color: string): string {
  const w = Math.min(100, Math.abs(pctVal));
  return '<div class="bar" style="height:6px"><div class="bar-fill" style="width:' + w + '%;background:' + color + '"></div></div>';
}

export function renderInsights(): string {
  const s = S();
  const ui = getUi();
  const w = ui.insightsWindow || 365;
  const head =
    '<div class="back-row"><div class="title">📊 ' + L('Инсайты', 'Insights') + '</div>' +
    '<div class="range-chips">' +
    ([90, 365] as Array<90 | 365>).map((n) => '<button class="chip' + (w === n ? ' active' : '') + '" data-a="ins-window" data-n="' + n + '">' + n + L('д', 'd') + '</button>').join('') +
    '</div></div>';

  if (!isPro()) {
    return '<div class="screen">' + head +
      '<div class="card empty"><div class="e-ico">🔭</div>' +
      '<div>' + L('Insights — главное преимущество Pro: 12 месяцев аналитики, сравнение периодов и объяснения, почему график выглядит именно так.', 'Insights is the headline Pro advantage: 12 months of analytics, period comparison and explanations of why the chart looks the way it does.') + '</div>' +
      '<div class="hint" style="text-align:left;max-width:420px">' +
      ['📈 ' + L('как менялся индекс за 12 месяцев', 'how the index moved over 12 months'),
        '🧭 ' + L('в каких категориях ты стал сильнее', 'which areas made you stronger'),
        '🎯 ' + L('какие цели реально повлияли на результат', 'which goals actually moved the result'),
        '✅ ' + L('сколько дней было продуктивными', 'how many days were productive'),
        '🌱 ' + L('какие привычки держались дольше всего', 'which habits lasted longest'),
        '📉 ' + L('где снижение и почему', 'where the decline is and why'),
        '⚖️ ' + L('чем период отличается от предыдущего', 'how the period differs from the previous one')]
        .map((x) => '<div>— ' + x + '</div>').join('') + '</div>' +
      '<button class="btn gold" data-a="pro-open">🔑 ' + L('Открыть с Pro', 'Unlock with Pro') + '</button></div></div>';
  }

  const r = computeInsights(s, w);
  const dCls = r.index.deltaPct >= 0 ? 'up' : 'down';
  const kpi =
    '<div class="stats-grid">' +
    '<div class="stat-box"><div class="l">' + L('Индекс', 'Index') + '</div><div class="v ' + dCls + '">' + fmt(r.index.end) + ' <small style="font-size:11px">(' + (r.index.deltaPct >= 0 ? '+' : '') + Math.round(r.index.deltaPct) + '%)</small></div></div>' +
    '<div class="stat-box"><div class="l">' + L('Продуктивных дней', 'Productive days') + '</div><div class="v">' + r.productive.days + '<small style="font-size:11px">/' + r.productive.total + '</small></div></div>' +
    '<div class="stat-box"><div class="l">' + L('Заданий к прошлому', 'Tasks vs prev') + '</div><div class="v ' + (r.compare.tasksPct >= 0 ? 'up' : 'down') + '">' + (r.compare.tasksPct >= 0 ? '+' : '') + Math.round(r.compare.tasksPct) + '%</div></div>' +
    '<div class="stat-box"><div class="l">' + L('Тренд', 'Trend') + '</div><div class="v">' + (r.compare.trend === 'up' ? '🚀' : r.compare.trend === 'down' ? '🐢' : '➖') + '</div></div></div>';

  const months =
    sectionTitle(L('Индекс по месяцам', 'Index by month')) +
    '<div class="card set-group">' +
    r.index.months.map((m) =>
      '<div class="kv"><span class="k">' + m.label + '</span><span class="v ' + (m.pct >= 0 ? 'up' : 'down') + '">' + (m.pct >= 0 ? '+' : '') + (Math.round(m.pct * 10) / 10) + '%</span></div>' +
      bar(m.pct, m.pct >= 0 ? 'linear-gradient(90deg,#19b98a,var(--grn))' : 'var(--red)')
    ).join('') + '</div>';

  const cats =
    sectionTitle(L('Категории: сила и доля', 'Areas: strength & share')) +
    '<div class="card set-group">' +
    r.categories.map((c) =>
      '<div class="kv"><span class="k">' + META[c.cat].icon + ' ' + (lang() === 'en' ? META[c.cat].en : META[c.cat].ru) + ' · ' + c.share + '%</span>' +
      '<span class="v ' + (c.deltaPct >= 0 ? 'up' : 'down') + '">' + c.cur + ' ' + L('заданий', 'tasks') + ' (' + (c.deltaPct >= 0 ? '+' : '') + Math.round(c.deltaPct) + '%)</span></div>' +
      bar(c.share, META[c.cat].color)
    ).join('') + '</div>';

  const goals =
    sectionTitle(L('Влияние целей', 'Goal impact')) +
    (r.goals.length
      ? '<div class="feed">' + r.goals.map((g) =>
          '<div class="feed-row"><span class="feed-ico">🎯</span><span class="feed-label">' + L(g.title, g.title) + '</span>' +
          '<span class="feed-time">' + (lang() === 'en' ? g.note[1] : g.note[0]) + '</span><span class="feed-val up">+' + g.score + '</span></div>').join('') + '</div>'
      : '<div class="card empty" style="padding:18px"><div>' + L('За период целей не закрыто', 'No goals closed in the period') + '</div></div>');

  const habits =
    sectionTitle(L('Устойчивость привычек', 'Habit durability')) +
    (r.habits.length
      ? '<div class="feed">' + r.habits.map((h) =>
          '<div class="feed-row"><span class="feed-ico">' + h.emoji + '</span><span class="feed-label">' + L(h.name, h.name) + '</span>' +
          '<span class="feed-time">' + L('сейчас', 'now') + ': ' + h.current + '</span><span class="feed-val">' + h.longest + ' ' + L('дн. рекорд', 'd best') + '</span></div>').join('') + '</div>'
      : '<div class="card empty" style="padding:18px"><div>' + L('Привычек пока нет', 'No habits yet') + '</div></div>');

  const decl = r.declines.length
    ? sectionTitle(L('⚠️ Снижения и причины', '⚠️ Declines & reasons')) +
      '<div class="feed">' + r.declines.map((d) =>
        '<div class="feed-row down"><span class="feed-ico">📉</span><span class="feed-label">' + META[d.cat].icon + ' ' + (lang() === 'en' ? META[d.cat].en : META[d.cat].ru) + ' −' + Math.round(-d.deltaPct) + '%</span></div>' +
        '<div class="how">' + (lang() === 'en' ? d.reason[1] : d.reason[0]) + '</div>').join('') + '</div>'
    : '';

  const cmp =
    sectionTitle(L('Сравнение с предыдущим периодом', 'Vs previous period')) +
    '<div class="card set-group">' +
    '<div class="kv"><span class="k">' + L('Задания', 'Tasks') + '</span><span class="v ' + (r.compare.tasksPct >= 0 ? 'up' : 'down') + '">' + (r.compare.tasksPct >= 0 ? '+' : '') + Math.round(r.compare.tasksPct) + '%</span></div>' +
    '<div class="kv"><span class="k">XP</span><span class="v ' + (r.compare.xpPct >= 0 ? 'up' : 'down') + '">' + (r.compare.xpPct >= 0 ? '+' : '') + Math.round(r.compare.xpPct) + '%</span></div>' +
    '<div class="kv"><span class="k">' + L('Продуктивные дни', 'Productive days') + '</span><span class="v ' + (r.compare.prodPct >= 0 ? 'up' : 'down') + '">' + (r.compare.prodPct >= 0 ? '+' : '') + Math.round(r.compare.prodPct) + '%</span></div>' +
    '<div class="kv"><span class="k">' + L('Индекс, п.п. к прошлому', 'Index, pp vs prev') + '</span><span class="v ' + (r.compare.indexPp >= 0 ? 'up' : 'down') + '">' + (r.compare.indexPp >= 0 ? '+' : '') + r.compare.indexPp + '</span></div></div>';

  const story =
    sectionTitle(L('🪞 Что это значит', '🪞 What it means')) +
    '<div class="card set-group">' +
    r.narrative.map((p) => '<div class="mirror"><span class="m-ico">•</span><span class="m-txt">' + (lang() === 'en' ? p[1] : p[0]) + '</span></div>').join('') +
    '</div>';

  return '<div class="screen">' + head + kpi + months + cats + goals + habits + decl + cmp + story + '</div>';
}
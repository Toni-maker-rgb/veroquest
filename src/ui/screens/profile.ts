import { S } from '../../app/app-state.ts';
import { META, PRICE, MAX_FREEZES, BOOSTY, CAMPAIGN, TASK_COUNT } from '../../domain/catalog.ts';
import { totalTasks, totalNotes, activeDays } from '../../domain/progression/stats.ts';
import { ACH, unlockedCount } from '../../domain/achievements/achievements.ts';
import { xpPct, rankName } from '../../domain/progression/progression.ts';
import { ring, bar, sectionTitle, badge } from '../components/primitives.ts';
import { esc } from '../../security/validation/validation.ts';
import { getLock } from '../../security/pin-lock/pin-lock.ts';
import { isPro } from '../../security/licensing/licensing.ts';
import { dayOfTs, dateStr, dayNow } from '../../domain/time.ts';
import { L, fmt, lang } from '../i18n.ts';
import { href } from '../../app/router.ts';

function fmtDate(d: number): string {
  const x = new Date(d * 86400000);
  const gen = lang() === 'en'
    ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return x.getUTCDate() + ' ' + gen[x.getUTCMonth()] + ' ' + x.getUTCFullYear();
}

export function renderProfile(): string {
  const s = S();
  const lock = getLock();
  const pro = isPro();

  const head =
    '<div class="back-row"><div class="title">👤 ' + L('Профиль', 'Profile') + '</div>' +
    '<button class="btn ghost small" data-a="share-card">🖼 ' + L('Отчёт', 'Report') + '</button>' +
    '<button class="btn ghost small" data-a="share">📣 ' + L('Поделиться', 'Share') + '</button></div>';

  const hero =
    '<div class="card hero"><div class="ring-wrap">' + ring(92, 40, xpPct() / 100, '#5b6cff', 'pr') +
    '<div class="ring-num">' + s.level + '<small>' + L('УР.', 'LV.') + '</small></div></div>' +
    '<div class="hero-info"><div class="hero-name">' + esc(s.name) +
    '<button class="btn ghost small" data-a="name-open" aria-label="' + L('Изменить имя', 'Change name') + '">✎</button>' +
    (s.demo ? '<span class="demo-chip">DEMO</span>' : '') + '</div>' +
    '<div class="xp-line"><span class="rank">' + rankName(s.level) + '</span><span class="mono">' + fmt(s.xp) + ' XP</span></div>' +
    bar(xpPct(), 'xp') +
    '<div class="cat-meta" style="margin-top:8px"><span>🪙 ' + fmt(s.coins) + '</span><span>🧊 ' + s.freezes + '/' + MAX_FREEZES + '</span>' +
    '<span>🛡 ' + s.shields + '</span><span>🔥 ' + s.streak.best + '</span></div></div></div>';

  const proCard =
    '<div class="card set-group pro-card"><div class="set-label" style="color:var(--amb)">⭐ ' + L('Pro-лицензия', 'Pro license') + ' ' +
    badge(pro ? '✓ ' + L('активна', 'active') : L('бесплатно', 'free'), pro) + '</div>' +
    (pro && s.pro
      ? '<div class="kv"><span class="k">' + L('Тип', 'Type') + '</span><span class="v">' + esc(s.pro.sku) + '</span></div>' +
        '<div class="kv"><span class="k">' + L('Активирована', 'Activated') + '</span><span class="v">' + fmtDate(dayOfTs(s.pro.issued || Date.now())) + '</span></div>'
      : '<div class="hint">' +
        L(
          'Разовая лицензия. Главное — Insights: 12 месяцев аналитики, сравнение периодов и объяснения причин. Плюс CSV, годовой отчёт, OLED-тема. Без подписки и серверов.',
          'One-time license. Headline: Insights — 12 months of analytics, period comparison and causal explanations. Plus CSV, year report, OLED theme. No subscription, no servers.'
        ) +
        '</div><div class="ladder">' +
        CAMPAIGN.ladder.map((x, i) => '<span class="' + (i === 0 ? 'now' : '') + '">' + x.label + ' · ' + x.price + ' ₽</span>').join('') +
        '</div>') +
    '<div class="set-row">' +
    (pro ? '' : '<button class="btn gold" style="flex:1" data-a="pro-open">🔑 ' + L('Активировать', 'Activate') + '</button>' +
      '<a class="btn primary" style="flex:1" target="_blank" rel="noopener" href="' + BOOSTY + '">🔥 ' + L('Купить Pro', 'Buy Pro') + '</a>') +
    '</div><div class="set-row">' +
    '<button class="btn ghost" style="flex:1" data-a="csv">📤 CSV' + (pro ? '' : ' (Pro)') + '</button>' +
    '<button class="btn ghost" style="flex:1" data-a="year-card">🗓 ' + L('Годовой отчёт', 'Year report') + (pro ? '' : ' (Pro)') + '</button>' +
    '<button class="btn' + (s.prefs.theme === 'oled' ? ' primary' : ' ghost') + '" style="flex:1" data-a="theme">🌑 OLED' + (pro ? '' : ' (Pro)') + '</button>' +
    '</div></div>';

  const syncCard =
    '<a class="card sync-card" href="' + href({ screen: 'sync' }) + '"><span style="font-size:26px">☁️</span>' +
    '<div style="flex:1;min-width:0"><div class="sync-title">' + L('Синхронизация и защита', 'Sync & protection') + '</div>' +
    '<div class="hint">' + L('Автосохранение · копии · PIN', 'Autosave · backups · PIN') + '</div></div>' +
    badge(lock ? '🔐 PIN' : '✓', !!lock) + '<span style="color:var(--dim)">→</span></a>';

  const stats =
    '<div class="stats-grid">' +
    [
      [L('Заданий', 'Tasks'), String(totalTasks(s))],
      [L('Лучшая серия', 'Best streak'), String(s.streak.best)],
      [L('Целей закрыто', 'Goals closed'), String(s.counters.goalsDone)],
      [L('Заметок', 'Notes'), String(totalNotes(s))],
      [L('Фокус-сессий', 'Focus sessions'), String(s.counters.focus)],
      [L('Активных дней', 'Active days'), String(activeDays(s))],
      [L('Пик индекса', 'Index peak'), fmt(s.asset.peak)],
      [L('Фотоотчётов', 'Photo reports'), String(s.counters.photos)]
    ]
      .map(([l, v]) => '<div class="stat-box"><div class="l">' + l + '</div><div class="v">' + v + '</div></div>')
      .join('') +
    '</div>';

  const ach =
    sectionTitle(L('Достижения', 'Achievements'), unlockedCount() + '/' + ACH.length) +
    '<div class="ach-grid">' +
    ACH.map((a) => {
      const u = !!s.ach[a.id];
      return (
        '<div class="ach ' + (u ? 'unlocked' : 'locked') + '"><div class="ach-ico">' + (u ? a.icon : '🔒') + '</div>' +
        '<div class="ach-name">' + (lang() === 'en' ? a.en : a.ru) + '</div>' +
        '<div class="ach-desc">' + (lang() === 'en' ? a.den : a.dru) + '</div></div>'
      );
    }).join('') +
    '</div>';

  const shop =
    sectionTitle(L('Магазин', 'Shop')) +
    '<div class="card">' +
    (
      [
        ['freeze', '🧊', L('Заморозка серии', 'Streak freeze'), L('Спасает серию при пропуске дня', 'Saves the streak on a missed day') + ' · ' + s.freezes + '/' + MAX_FREEZES, s.freezes >= MAX_FREEZES],
        ['boost', '⚡', L('XP-бустер ×2', 'XP boost ×2'), L('Удваивает опыт на 1 час', 'Doubles XP for 1 hour'), false],
        ['shield', '🛡', L('Щит серии', 'Streak shield'), L('Одноразовая защита от разрыва', 'One-time protection') + ' · ' + s.shields, false]
      ] as Array<[string, string, string, string, boolean]>
    )
      .map(
        ([k, i, n, d, dis]) =>
          '<div class="shop-row"><span class="shop-ico">' + i + '</span><div class="shop-info"><div class="shop-name">' + n + '</div>' +
          '<div class="shop-desc">' + d + '</div></div><button class="btn gold small" data-a="buy" data-k="' + k + '"' + (dis ? ' disabled' : '') + '>' +
          (dis ? L('Максимум', 'Maximum') : PRICE[k as 'freeze'] + ' 🪙') + '</button></div>'
      )
      .join('') +
    '</div>';

  const settings =
    sectionTitle(L('Настройки', 'Settings')) +
    '<div class="card set-group">' +
    '<div class="set-label">' + L('Язык', 'Language') + '</div>' +
    '<div class="set-row"><select id="set-lang" name="lang" class="g-sort" style="flex:1">' +
    '<option value="ru"' + (s.lang === 'ru' ? ' selected' : '') + '>Русский</option>' +
    '<option value="en"' + (s.lang === 'en' ? ' selected' : '') + '>English</option></select></div>' +
    '<div class="set-label">' + L('Звук', 'Sound') + '</div>' +
    '<div class="set-row"><button class="btn' + (s.sound ? ' primary' : ' ghost') + '" data-a="sound-toggle">' +
    (s.sound ? '🔊 ' + L('Вкл', 'On') : '🔇 ' + L('Выкл', 'Off')) + '</button></div>' +
    '<div class="set-label">' + L('Данные', 'Data') + '</div>' +
    '<div class="set-row"><button class="btn ghost" data-a="export">📤 ' + L('Экспорт JSON', 'Export JSON') + '</button>' +
    '<button class="btn ghost" data-a="import-trigger">📥 ' + L('Импорт', 'Import') + '</button>' +
    '<input type="file" id="import-file" name="import-file" accept="application/json,.json,.vqsync,text/plain" hidden></div>' +
    '<button class="btn danger full" data-a="reset-open">' + L('Сбросить всё', 'Reset everything') + '</button></div>';

  const about =
    '<div class="about">Veroquest · vero («' + L('правда', 'truth') + '») + quest. ' +
    L('Все данные хранятся только на твоём устройстве. Приложение не делает ни одного сетевого запроса: даже шрифты локальные.', 'All data stays on your device only. The app sends zero network requests — even fonts are local.') + '<br>' +
    TASK_COUNT + ' ' + L('заданий', 'tasks') + ' · ' + ACH.length + ' ' + L('достижений', 'achievements') + ' · © 2026 Veroquest</div>';

  return '<div class="screen">' + head + hero + proCard + syncCard + stats + ach + shop + settings + about + '</div>';
}

export function profileMeta(): { color: string } {
  return { color: META.life.color };
}

export function todayKey(): string {
  return dateStr(dayNow());
}
import { S } from '../../app/app-state.ts';
import { CATS, META, MAX_ACTIVE, MAX_FREEZES, HONESTY, TASK_INDEX, CAMPAIGN } from '../../domain/catalog.ts';
import { dayNow, fmtTime, DAY_MS } from '../../domain/time.ts';
import { deltaToday } from '../../domain/assets/assets.ts';
import { xpPct, rankName } from '../../domain/progression/progression.ts';
import { catStreak, dayWord } from '../../domain/streaks/streaks.ts';
import { todayTasks, taskName } from '../../domain/tasks/tasks.ts';
import { ring, bar, sectionTitle, icon } from '../components/primitives.ts';
import { esc } from '../../security/validation/validation.ts';
import { L, fmt, lang } from '../i18n.ts';
import { isPro } from '../../security/licensing/licensing.ts';
import { href } from '../../app/router.ts';

export function campaignCard(): string {
  const left = Math.max(0, CAMPAIGN.end - Date.now());
  const cd = left
    ? Math.floor(left / DAY_MS) + L('д ', 'd ') + Math.floor((left % DAY_MS) / 3600000) + L('ч', 'h')
    : L('цена 990 ₽', 'price 990 ₽');
  return (
    '<div class="card camp"><div class="camp-title">🎄 ' + L(CAMPAIGN.title[0], CAMPAIGN.title[1]) + '</div>' +
    '<div class="hint" style="margin:6px 0 8px">' + L(CAMPAIGN.sub[0], CAMPAIGN.sub[1]) + ' ' +
    L('Pro по цене ранней птицы — до 24 декабря.', 'Early-bird Pro until Dec 24.') + '</div>' +
    '<div class="kv"><span class="k">' + L('до повышения цены', 'until price rise') + '</span><span class="v" id="camp-cd">' + cd + '</span></div>' +
    '<div class="ladder">' +
    CAMPAIGN.ladder.map((x, i) => '<span class="' + (i === 0 ? 'now' : '') + '">' + x.label + ' · ' + x.price + ' ₽</span>').join('') +
    '</div>' +
    '<div class="set-row" style="margin-top:10px"><a class="btn gold" style="flex:1" target="_blank" rel="noopener" href="https://boosty.to/veroquest">🔥 ' +
    L('Забрать Pro за 490 ₽', 'Get Pro for 490 ₽') + '</a>' +
    '<button class="btn ghost" style="flex:1" data-a="pro-open">' + (isPro() ? '⭐ ' + L('Pro активен', 'Pro active') : '🔑 ' + L('Активировать', 'Activate')) + '</button></div></div>'
  );
}

export function renderToday(): string {
  const s = S();
  const today = dayNow();
  const d = deltaToday();
  const dCls = d >= 0 ? 'up' : 'down';
  const dTxt = (d >= 0 ? '▲ +' : '▼ ') + d.toFixed(1) + '%';

  const hero =
    '<div class="card hero"><div class="ring-wrap">' + ring(92, 40, xpPct() / 100, '#5b6cff', 'hr') +
    '<div class="ring-num">' + s.level + '<small>' + L('УР.', 'LV.') + '</small></div></div>' +
    '<div class="hero-info"><div class="hero-name">' + esc(s.name) + '<span class="rank">' + rankName(s.level) + '</span>' +
    (s.demo ? '<span class="demo-chip">DEMO</span>' : '') + '</div>' +
    '<div class="xp-line"><span class="mono">' + fmt(s.xp) + ' / ' + fmt(xpReqNext()) + ' XP</span><span>' + L('до следующего уровня', 'to next level') + '</span></div>' +
    bar(xpPct(), 'xp') +
    (s.boostUntil > Date.now() ? '<div class="boost-line">⚡ XP×2 · ' + fmtTime(s.boostUntil - Date.now()) + '</div>' : '') +
    '</div><a class="index-mini" href="' + href({ screen: 'assets' }) + '"><div class="l">' + L('Индекс себя', 'Self index') + '</div>' +
    '<div class="v mono">' + fmt(s.asset.value) + '</div><div class="d ' + dCls + '">' + dTxt + '</div><canvas id="spark"></canvas></a></div>';

  const actions =
    '<div class="set-row">' +
    '<button class="btn primary" style="flex:1;min-width:150px" data-a="install" data-install hidden>📲 ' + L('Установить приложение', 'Install app') + '</button>' +
    '<span class="chip-ok" data-installed-chip hidden>✓ ' + L('приложение установлено', 'app installed') + '</span>' +
    '<button class="btn gold" style="flex:1;min-width:150px" data-a="donate-open">☕ ' + L('Поддержать проект', 'Support the project') + '</button>' +
    '<button class="btn ghost" style="flex:1;min-width:150px" data-a="share-card">🖼 ' + L('Карточка отчёта', 'Report card') + '</button></div>';

  const frozen = s.freezeUsedDay === today;
  const notDone = s.streak.lastDay !== today;
  const streak =
    '<div class="card streak-row' + (frozen ? ' frozen' : '') + '"><span class="streak-flame">' + (frozen ? '🧊' : '🔥') + '</span>' +
    '<div><div class="streak-num">' + s.streak.n + ' ' + dayWord(s.streak.n) + '</div>' +
    '<div class="streak-sub' + (notDone && s.streak.n > 0 ? ' alert' : '') + '">' +
    (notDone ? '⏳ ' + L('сегодня ещё пусто', 'empty today') : '✅ ' + L('сегодня отмечено', 'marked today')) +
    ' · ' + L('рекорд', 'best') + ': ' + s.streak.best + '</div></div>' +
    '<div class="streak-pills">' +
    (s.freezes > 0 ? '<span class="mini-pill">🧊 ' + s.freezes + '/' + MAX_FREEZES + '</span>' : '') +
    (s.shields > 0 ? '<span class="mini-pill shield">🛡 ' + s.shields + '</span>' : '') + '</div></div>';

  let mirror = '';
  if (s.mirrorDismissedDay !== today) {
    const h = HONESTY[today % HONESTY.length];
    mirror =
      '<div class="mirror"><span class="m-ico">🪞</span><span class="m-txt"><b>' + L('Кодекс честности.', 'Honesty code.') + '</b> ' +
      (lang() === 'en' ? h[1] : h[0]) + '</span><button class="m-x" data-a="mirror-dismiss" aria-label="' + L('Закрыть', 'Close') + '">✕</button></div>';
  }

  const ev = s.event
    ? '<div class="event">' +
      (s.event.type === 'xp'
        ? L('⚡ Событие дня: двойной XP!', '⚡ Event: double XP!')
        : s.event.type === 'coins'
          ? L('🪙 Событие дня: двойные монеты!', '🪙 Event: double coins!')
          : L('🧊 Событие дня: +1 заморозка!', '🧊 Event: +1 freeze!')) +
      '</div>'
    : '';

  let quest = '';
  if (s.quest) {
    const qx = TASK_INDEX[s.quest.id];
    if (qx) {
      quest =
        '<div class="card quest' + (s.quest.done ? ' done' : '') + '"><div class="q-l">' + L('✨ Квест дня', '✨ Daily quest') + '</div>' +
        '<div class="q-t">' + META[s.quest.cat].icon + ' ' + esc(taskName(qx)) + '</div>' +
        '<div class="q-r">' + L('Бонус: +6 🪙 и +30 XP', 'Bonus: +6 🪙 and +30 XP') + '</div>' +
        (s.quest.done
          ? '<button class="btn ghost full" disabled>' + L('✓ Квест выполнен', '✓ Quest done') + '</button>'
          : '<button class="btn gold full" data-a="go-cat" data-cat="' + s.quest.cat + '">' + L('К заданию →', 'Go to task →') + '</button>') +
        '</div>';
    }
  }

  const act = Object.entries(s.active);
  let activeHtml = '';
  if (act.length) {
    activeHtml =
      sectionTitle(L('⚡ Активные вызовы', '⚡ Active challenges'), act.length + '/' + MAX_ACTIVE) +
      '<div class="active-strip">' +
      act
        .map(([id, c]) => {
          const x = TASK_INDEX[id];
          if (!x) return '';
          const rem = c.deadline - Date.now();
          const urg = rem < 60000;
          return (
            '<div class="active-item"><span>' + META[c.cat].icon + '</span><span class="a-name">' + esc(taskName(x)) + '</span>' +
            '<span class="mono timer-text' + (urg ? ' urgent' : '') + '" data-timer="' + id + '">' + fmtTime(rem) + '</span>' +
            '<button class="btn success small" data-a="finish" data-cat="' + c.cat + '" data-id="' + id + '">' + L('✓ Завершить', '✓ Complete') + '</button>' +
            '<button class="btn ghost small" data-a="abort" data-id="' + id + '" aria-label="' + L('Отменить', 'Cancel') + '">✕</button></div>'
          );
        })
        .join('') +
      '</div>';
  }

  const p = s.pomo;
  const pm = Math.floor(p.left / 60);
  const ps = p.left % 60;
  const modes: Array<[string, string]> = [
    ['focus', L('Фокус', 'Focus')],
    ['break', L('Перерыв', 'Break')],
    ['long', L('Длинный', 'Long')]
  ];
  const focus =
    '<div class="card focus-card"><div class="focus-top"><span class="focus-title">🧠 ' + L('Фокус-сессия', 'Focus session') + '</span>' +
    modes.map(([m, label]) => '<button class="mode-chip' + (p.mode === m ? ' active' : '') + '" data-a="pomo-mode" data-mode="' + m + '">' + label + '</button>').join('') +
    '</div><div class="pomo-time" id="pomo-time">' + String(pm).padStart(2, '0') + ':' + String(ps).padStart(2, '0') + '</div>' +
    '<div class="focus-ctrl"><button class="btn primary" data-a="pomo-toggle">' + (p.running ? '⏸ ' + L('Пауза', 'Pause') : '▶ ' + L('Старт', 'Start')) + '</button>' +
    '<button class="btn ghost" data-a="pomo-reset">↺ ' + L('Сброс', 'Reset') + '</button></div>' +
    '<div class="focus-meta mono">' + s.counters.focus + ' ' + L('сессий', 'sessions') + ' · ' + s.counters.focusMin + ' ' + L('минут', 'minutes') + '</div></div>';

  const cats =
    sectionTitle(L('Сферы жизни', 'Life areas')) +
    '<div class="cat-grid">' +
    CATS.map((c) => {
      const cc = s.cats[c];
      const n = todayTasks(c).length;
      return (
        '<a class="cat-tile" style="--cc:' + META[c].color + '" href="' + href({ screen: 'category', cat: c }) + '">' +
        '<div class="cat-ico">' + META[c].icon + '</div><div class="cat-body">' +
        '<div class="cat-name">' + (lang() === 'en' ? META[c].en : META[c].ru) + '<span class="cat-cp">' + cc.cp + '/10 CP</span></div>' +
        '<div class="bar"><div class="bar-fill" style="width:' + cc.cp * 10 + '%;background:linear-gradient(90deg,' + META[c].color + ',#fff)"></div></div>' +
        '<div class="cat-meta"><span>🔥 ' + catStreak(cc) + '</span><span>✅ ' + cc.done + '</span><span>📋 ' + n + '</span></div></div></a>'
      );
    }).join('') +
    '</div>';

  const combo =
    s.combo.day === today && s.combo.n > 1
      ? '<div class="event combo">⚡ ' + L('Комбо дня', 'Daily combo') + ': ×' + s.combo.n + '</div>'
      : '';

  const demo = s.demo
    ? '<div class="mirror"><span class="m-ico">🎬</span><span class="m-txt">' +
      L('Это демо-история: 24 дня жизни с ростом и честными падениями. Твоя начнётся с первого задания.', 'This is a demo history: 24 days with growth and honest drops. Yours starts with the first task.') +
      '</span><button class="btn ghost small" data-a="reset-open">' + L('Начать свою', 'Start mine') + '</button></div>'
    : '';

  return '<div class="screen">' + hero + campaignCard() + actions + demo + streak + mirror + ev + combo + quest + activeHtml + focus + cats + '</div>';
}

function xpReqNext(): number {
  const s = S();
  const l = s.level + 1;
  return l <= 1 ? 0 : 60 * (l - 1) * (l - 1) + 40 * (l - 1);
}

export function todayIcon(): string {
  return icon('today');
}
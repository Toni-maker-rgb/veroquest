import { S } from '../../app/app-state.ts';
import { CATS, META, CAMPAIGN, BOOSTY, TASK_COUNT } from '../../domain/catalog.ts';
import { dayNow, dateStr, parseDate } from '../../domain/time.ts';
import { esc } from '../../security/validation/validation.ts';
import { getUi } from '../ui-state.ts';
import { modalShell } from '../components/overlay.ts';
import { L, lang } from '../i18n.ts';
import { goalReward } from '../../domain/goals/goals.ts';
import type { Goal } from '../../domain/types.ts';

export function renderModal(): string {
  const m = getUi().modal;
  if (!m) return '';
  const s = S();
  let inner = '';

  if (m.type === 'goalForm') {
    const g = m.id ? s.goals.find((x) => x.id === m.id) : null;
    const v = g || { title: '', cat: 'reading', target: 100, unit: '', deadline: dayNow() + 30, linked: false, progress: 0, created: dayNow(), status: 'active', id: '', doneAt: 0, updatedAt: 0 };
    const span = Math.max(7, Math.min(120, v.deadline - dayNow()));
    const rx = 40 + span * 2;
    const rc = 4 + Math.floor(span / 10);
    inner =
      '<div class="modal-title">' + (g ? L('Изменить цель', 'Edit goal') : L('Новая цель', 'New goal')) + '</div>' +
      '<div class="field"><label for="gf-title">' + L('Название цели', 'Goal title') + '</label>' +
      '<input id="gf-title" name="goal-title" maxlength="60" placeholder="' + L('Например: прочитать «Атомные привычки»', 'E.g. read Atomic Habits') + '" value="' + esc(v.title) + '"></div>' +
      '<div class="field"><label for="gf-cat">' + L('Сфера', 'Area') + '</label><select id="gf-cat" name="goal-cat">' +
      [...CATS, 'life' as const].map((c) => '<option value="' + c + '"' + (v.cat === c ? ' selected' : '') + '>' + META[c].icon + ' ' + (lang() === 'en' ? META[c].en : META[c].ru) + '</option>').join('') +
      '</select></div>' +
      '<div class="field-row"><div class="field"><label for="gf-target">' + L('Цель (число)', 'Target') + '</label>' +
      '<input id="gf-target" name="goal-target" type="number" min="1" value="' + v.target + '"></div>' +
      '<div class="field"><label for="gf-unit">' + L('Единица', 'Unit') + '</label>' +
      '<input id="gf-unit" name="goal-unit" maxlength="12" placeholder="' + L('страниц / раз / ₽', 'pages / times / $') + '" value="' + esc(v.unit) + '"></div></div>' +
      '<div class="field"><label for="gf-deadline">' + L('Дедлайн', 'Deadline') + '</label>' +
      '<input id="gf-deadline" name="goal-deadline" type="date" min="' + dateStr(dayNow()) + '" value="' + dateStr(v.deadline) + '"></div>' +
      '<label class="check-row"><input type="checkbox" id="gf-linked" name="goal-linked"' + (v.linked ? ' checked' : '') + '>' +
      '<span>' + L('Автопрогресс: +1 за каждое задание этой сферы', 'Auto-progress: +1 per task in this area') + '</span></label>' +
      '<div class="reward-preview">' + L('Награда', 'Reward') + ': ~' + rx + ' XP · ' + rc + ' 🪙 · 📈+30</div>' +
      (m.err ? '<div class="form-err">' + esc(m.err) + '</div>' : '') +
      '<div class="modal-actions"><button class="btn primary" data-a="goal-submit"' + (m.id ? ' data-id="' + m.id + '"' : '') + '>' +
      (g ? L('Сохранить', 'Save') : L('Создать цель', 'Create goal')) + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>';
  } else if (m.type === 'name') {
    inner =
      '<div class="modal-title">' + L('Имя героя', 'Hero name') + '</div>' +
      '<div class="field"><input id="name-input" name="hero-name" autocomplete="nickname" maxlength="20" value="' + esc(s.name) + '"></div>' +
      '<div class="modal-actions"><button class="btn primary" data-a="name-save">' + L('Сохранить', 'Save') + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>';
  } else if (m.type === 'pinSet') {
    inner =
      '<div class="modal-title">🔐 ' + L('Установить PIN', 'Set PIN') + '</div>' +
      '<div class="field"><label for="pin1">' + L('4–8 цифр', '4–8 digits') + '</label>' +
      '<input id="pin1" name="pin-new" type="password" inputmode="numeric" maxlength="8" placeholder="••••" autocomplete="new-password"></div>' +
      '<div class="field"><label for="pin2">' + L('Повтори PIN', 'Repeat PIN') + '</label>' +
      '<input id="pin2" name="pin-repeat" type="password" inputmode="numeric" maxlength="8" placeholder="••••" autocomplete="new-password"></div>' +
      (m.err ? '<div class="form-err">' + esc(m.err) + '</div>' : '') +
      '<div class="modal-actions"><button class="btn primary" data-a="pin-save">' + L('Сохранить', 'Save') + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>';
  } else if (m.type === 'pinOff') {
    inner =
      '<div class="modal-title">' + L('Снять PIN', 'Remove PIN') + '</div>' +
      '<div class="field"><label for="pin-cur">' + L('Текущий PIN', 'Current PIN') + '</label>' +
      '<input id="pin-cur" name="pin-current" type="password" inputmode="numeric" maxlength="8" placeholder="••••" autocomplete="off"></div>' +
      (m.err ? '<div class="form-err">' + esc(m.err) + '</div>' : '') +
      '<div class="modal-actions"><button class="btn danger" data-a="pin-off-save">' + L('Снять', 'Remove') + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>';
  } else if (m.type === 'pro') {
    inner =
      '<div class="modal-title">🔑 ' + L('Активация Pro', 'Activate Pro') + '</div>' +
      '<div class="hint">' +
      L(
        'Pro открывает Insights (12 месяцев аналитики с объяснениями), CSV, годовой отчёт и OLED. Код приходит после оплаты на Boosty; проверка подписи ECDSA — офлайн на устройстве.',
        'Pro unlocks Insights (12 months of analytics with explanations), CSV, year report and OLED. The code arrives after Boosty payment; ECDSA verification runs offline on device.'
      ) +
      '</div>' +
      '<textarea class="code-box" id="pro-code" name="license-code" placeholder="VQPRO2.…" aria-label="' + L('Код лицензии', 'License code') + '"></textarea>' +
      '<button class="btn ghost full" data-a="pro-file-trigger">📄 ' + L('Загрузить файл лицензии (без копирования)', 'Load license file (no copying)') + '</button>' +
      '<input type="file" id="pro-file" name="license-file" accept=".txt,.vqlic,text/plain" hidden>' +
      '<div class="ladder">' + CAMPAIGN.ladder.map((x, i) => '<span class="' + (i === 0 ? 'now' : '') + '">' + x.label + ' · ' + x.price + ' ₽</span>').join('') + '</div>' +
      (m.err ? '<div class="form-err">' + esc(m.err) + '</div>' : '') +
      '<div class="modal-actions"><button class="btn primary" data-a="pro-activate">' + L('Активировать', 'Activate') + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>' +
      '<a class="btn gold full" target="_blank" rel="noopener" href="' + BOOSTY + '">🔥 ' + L('Купить Pro на Boosty', 'Buy Pro on Boosty') + '</a>';
  } else if (m.type === 'viewSave') {
    inner =
      '<div class="modal-title">' + L('Сохранить вид', 'Save view') + '</div>' +
      '<div class="hint">' + L('Текущий фильтр, сортировка и запрос сохранятся как быстрый вид.', 'Current filter, sort and query will be saved as a quick view.') + '</div>' +
      '<div class="field"><input id="view-name" name="view-name" maxlength="24" placeholder="' + L('Например: ⚡ Эта неделя', 'E.g. ⚡ This week') + '"></div>' +
      '<div class="modal-actions"><button class="btn primary" data-a="view-save-ok">' + L('Сохранить', 'Save') + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>';
  } else if (m.type === 'changelog') {
    const items: Array<[string, string, string]> = [
      ['🧩', 'Модульная архитектура', 'Modular architecture'],
      ['📈', 'Графики без внешних библиотек', 'Charts with zero dependencies'],
      ['⭐', 'Pro: CSV, годовой отчёт, OLED', 'Pro: CSV, year report, OLED'],
      ['🛰', 'Синхронизация кодом с AES-256', 'Code sync with AES-256'],
      ['🔐', 'PIN на PBKDF2-150k', 'PIN with PBKDF2-150k']
    ];
    inner =
      '<div class="modal-title">✨ ' + L('Что нового в 4.0', 'What’s new in 4.0') + '</div><div class="cl-list">' +
      items.map(([i, ru, en]) => '<div><span class="ci">' + i + '</span><span>' + (lang() === 'en' ? en : ru) + '</span></div>').join('') +
      '</div><div class="hint">' + TASK_COUNT + ' ' + L('заданий · 5 сфер · офлайн навсегда', 'tasks · 5 areas · offline forever') + '</div>' +
      '<div class="modal-actions"><button class="btn primary" data-a="close-modal">' + L('Понятно', 'Got it') + '</button></div>';
  } else if (m.type === 'confirm') {
    inner =
      '<div class="modal-title">' + esc(m.title || '') + '</div>' +
      '<div class="muted" style="font-size:13px;line-height:1.6">' + esc(m.text || '') + '</div>' +
      '<div class="modal-actions"><button class="btn danger" data-a="confirm-ok">' + L('Подтвердить', 'Confirm') + '</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Отмена', 'Cancel') + '</button></div>';
  } else if (m.type === 'donate') {
    const why: Array<[string, string, string, string, string]> = [
      ['🛡', 'Независимость и приватность', 'Independence & privacy', 'Veroquest живёт без рекламы, трекеров и продажи данных. Серверов нет — значит и сливать нечего.', 'No ads, trackers or data selling. No servers means nothing to leak.'],
      ['🧑‍💻', 'Время разработки', 'Development time', 'Каждая фича и фикс — это часы работы. Поддержка держит устойчивый темп обновлений.', 'Every feature and fix is hours of work. Support keeps a steady release pace.'],
      ['🌐', 'Инфраструктура', 'Infrastructure', 'Домен и хостинг стоят денег каждый год. Поддержка держит ссылку живой.', 'Domain and hosting cost money yearly. Support keeps the link alive.'],
      ['⚖️', 'Честность не продаётся', 'Honesty is not for sale', 'Деньги не влияют на индекс, серии и награды. Прокачать себя можно только делами.', 'Money never affects index, streaks or rewards. Progress is earned only by deeds.']
    ];
    const budget: Array<[number, string, string, string]> = [
      [60, '#2dd4a0', 'разработка', 'development'],
      [20, '#5b6cff', 'инфраструктура', 'infrastructure'],
      [10, '#c855f7', 'дизайн', 'design'],
      [10, '#ffb020', 'резерв', 'reserve']
    ];
    const tiers: Array<[number, string, string, string, string]> = [
      [100, '☕', 'Кофе', 'Coffee', 'Спасибо автору'],
      [500, '⚡', 'Поддержка', 'Support', 'Ранний доступ к фичам'],
      [1500, '🚀', 'Спонсор', 'Sponsor', 'Предложения новых сфер'],
      [5000, '💎', 'Меценат', 'Patron', 'Имя на странице проекта']
    ];
    inner =
      '<div class="don-hero"><span class="dh-ico">☕</span><div><div class="modal-title">' + L('Почему поддержка важна', 'Why support matters') + '</div>' +
      '<div class="hint">' + L('Veroquest — честная RPG жизни без рекламы и подписок.', 'An honest life RPG with no ads and no subscriptions.') + '</div></div></div>' +
      why.map((w) => '<div class="dw"><span class="i">' + w[0] + '</span><div><b>' + (lang() === 'en' ? w[2] : w[1]) + '</b><span>' + (lang() === 'en' ? w[4] : w[3]) + '</span></div></div>').join('') +
      '<div class="set-label">' + L('Куда идут деньги', 'Where the money goes') + '</div>' +
      budget
        .map(
          (b) =>
            '<div class="bb"><span>' + (lang() === 'en' ? b[3] : b[2]) + '</span><span class="bar"><i style="width:' + b[0] + '%;background:' + b[1] + '"></i></span>' +
            '<span class="mono" style="text-align:right">' + b[0] + '%</span></div>'
        )
        .join('') +
      '<div class="set-label">' + L('Уровни поддержки', 'Support tiers') + '</div>' +
      '<div class="don-tiers">' +
      tiers
        .map(
          (t, i) =>
            '<button class="don-tier' + (i === 1 ? ' hot' : '') + '" data-a="boosty"><span class="tn">' + t[1] + ' ' + (lang() === 'en' ? t[3] : t[2]) + '</span>' +
            '<span class="tp">' + t[0] + ' ₽</span><span class="td">' + t[4] + '</span></button>'
        )
        .join('') +
      '</div>' +
      '<div class="hint">' + L('Поддержка добровольна и не даёт игровых преимуществ. Ядро бесплатно навсегда.', 'Support is voluntary and grants no gameplay advantage. Core is free forever.') + '</div>' +
      '<div class="modal-actions"><button class="btn gold" data-a="boosty">🔥 Boosty</button>' +
      '<button class="btn ghost" data-a="close-modal">' + L('Закрыть', 'Close') + '</button></div>';
  }

  return modalShell(inner);
}

export function readGoalDraft(): { title: string; cat: string; target: number; unit: string; deadline: number | null; linked: boolean } {
  const val = (id: string): string => {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    return el ? el.value : '';
  };
  const linkedEl = document.getElementById('gf-linked') as HTMLInputElement | null;
  return {
    title: val('gf-title').trim(),
    cat: val('gf-cat') || 'life',
    target: parseFloat(val('gf-target')),
    unit: val('gf-unit').trim() || L('раз', 'times'),
    deadline: parseDate(val('gf-deadline')),
    linked: !!(linkedEl && linkedEl.checked)
  };
}

export function goalPreview(g: Goal): string {
  const r = goalReward(g);
  return '+' + r.xp + ' XP · +' + r.coins + ' 🪙';
}
import { getUi } from '../ui-state.ts';
import { CATS, META } from '../../domain/catalog.ts';
import { esc } from '../../security/validation/validation.ts';
import { logo } from '../components/primitives.ts';
import { L, lang } from '../i18n.ts';

export function renderOnboarding(): string {
  const o = getUi().ob;
  const dots = [1, 2, 3]
    .map((i) => '<div class="dot' + (i === o.step ? ' active' : i < o.step ? ' done' : '') + '"></div>')
    .join('');
  let content = '';
  let actions = '';
  if (o.step === 1) {
    content =
      '<div class="ob-ico">⚔️</div><div class="ob-title">' + L('Добро пожаловать в Veroquest', 'Welcome to Veroquest') + '</div>' +
      '<div class="ob-text">' +
      L(
        'Vero — «правда» по-латыни. Это RPG, где прокачиваешь не персонажа, а себя. Задания, цели, календарь и индекс твоих активов — всё честно.',
        'Vero means “truth” in Latin. This is an RPG where you level up not a character but yourself. Tasks, goals, a calendar and your asset index — all honest.'
      ) +
      '</div>' +
      '<input class="ob-input" id="ob-name" name="hero-name" autocomplete="nickname" maxlength="20" placeholder="' + L('Как тебя зовут?', 'What is your name?') + '" value="' + esc(o.name) + '">';
    actions = '<button class="btn primary ob-btn" data-a="ob-next">' + L('Далее →', 'Next →') + '</button>';
  } else if (o.step === 2) {
    content =
      '<div class="ob-ico">🧭</div><div class="ob-title">' + L('Что тебе близко?', 'What resonates with you?') + '</div>' +
      '<div class="ob-text">' + L('Выбери минимум две сферы — с них начнётся путь', 'Pick at least two areas to begin') + '</div>' +
      '<div class="ob-cats">' +
      CATS.map(
        (c) =>
          '<button class="ob-cat' + (o.cats.includes(c) ? ' sel' : '') + '" data-a="ob-cat" data-cat="' + c + '">' +
          '<span class="i">' + META[c].icon + '</span><span class="n">' + (lang() === 'en' ? META[c].en : META[c].ru) + '</span></button>'
      ).join('') +
      '</div>';
    actions =
      '<button class="btn primary ob-btn" data-a="ob-next"' + (o.cats.length < 2 ? ' disabled' : '') + '>' + L('Далее →', 'Next →') + '</button>' +
      '<button class="ob-back" data-a="ob-back">' + L('← Назад', '← Back') + '</button>';
  } else {
    content =
      '<div class="ob-ico">🪞</div><div class="ob-title">' + L('Кодекс честности', 'The honesty code') + '</div>' +
      '<div class="ob-text">' +
      L(
        'Здесь нет судьи и проверок. Обмануть приложение — значит обмануть самого себя: график в зеркале не перерисуешь.',
        'There is no judge and no checks here. Cheating the app means cheating yourself: you cannot redraw the chart in the mirror.'
      ) +
      '</div>' +
      '<label class="check-row pledge"><input type="checkbox" id="ob-pledge" name="pledge"' + (o.pledge ? ' checked' : '') + '>' +
      '<span>' + L('Я понимаю: обман приложения — обман себя. Играю честно.', 'I understand: cheating the app is cheating myself. I play honestly.') + '</span></label>';
    actions =
      '<button class="btn primary ob-btn" data-a="ob-demo"' + (o.pledge ? '' : ' disabled') + '><span>' + L('Осмотреться с демо-историей', 'Explore with a demo history') + '</span>' +
      '<span class="sub">' + L('24 дня жизни: рост, цели, заметки и честные падения активов.', '24 days of life: growth, goals, notes and honest asset drops.') + '</span></button>' +
      '<button class="btn ghost ob-btn" data-a="ob-fresh"' + (o.pledge ? '' : ' disabled') + '><span>' + L('Начать с чистого листа', 'Start from a blank page') + '</span>' +
      '<span class="sub">' + L('Пустой график. Чистая история. Только ты.', 'An empty chart. A clean history. Just you.') + '</span></button>' +
      '<button class="ob-back" data-a="ob-back">' + L('← Назад', '← Back') + '</button>';
  }
  return (
    '<div class="ob"><div class="ob-brand">' + logo(40) + '<span class="ob-word">VEROQUEST</span></div>' +
    '<div class="ob-dots">' + dots + '</div><div class="ob-step">' + content + '</div><div class="ob-actions">' + actions + '</div></div>'
  );
}
import type { CategoryId, GoalCategory, TaskDef } from './types.ts';

export const APP_VERSION = '4.0.0';
export const SCHEMA = 4;
export const SAVE_KEY = 'veroquest.save.v4';
export const LOCK_KEY = 'veroquest.lock.v4';
export const SESS_KEY = 'veroquest.unlocked';
export const PRO_KEY = 'veroquest.pro.v4';
export const WATERMARK = 'Veroquest © 2026 · sealed account copy';
export const BOOSTY = 'https://boosty.to/veroquest';

export const MAX_ACTIVE = 5;
export const MAX_FREEZES = 3;
export const COOLDOWN = 45 * 60 * 1000;
export const MISS_PCT = 6;
export const FAIL_PCT = 3;
export const BREAK_PCT = 5;
export const PRICE: Record<'freeze' | 'boost' | 'shield', number> = { freeze: 12, boost: 25, shield: 60 };

export const CATS: CategoryId[] = ['training', 'finance', 'reading', 'health', 'study'];

export const META: Record<GoalCategory, { icon: string; color: string; ru: string; en: string }> = {
  training: { icon: '🏋️', color: '#ff6b5e', ru: 'Тренировки', en: 'Training' },
  finance: { icon: '💰', color: '#ffb020', ru: 'Финансы', en: 'Finance' },
  reading: { icon: '📖', color: '#39c6ff', ru: 'Чтение', en: 'Reading' },
  health: { icon: '❤️', color: '#2dd4a0', ru: 'Здоровье', en: 'Health' },
  study: { icon: '🎓', color: '#c855f7', ru: 'Учёба', en: 'Study' },
  life: { icon: '🧭', color: '#5b6cff', ru: 'Личное', en: 'Personal' }
};

export const DIFF_CP = [0, 1, 2, 3, 5, 7, 10, 15];
export const DIFF_XP = [0, 6, 12, 20, 32, 48, 70, 100];
export const DIFF_MIN = [0, 1, 2, 3, 4, 6, 8, 11];
export const DIFF_TIME = [0, 600, 1200, 1800, 2700, 3600, 5400, 7200];
export const MUL = [0, 1, 2, 3, 5, 8, 12, 20];
export const STARS = ['', '★☆☆☆☆☆☆', '★★☆☆☆☆☆', '★★★☆☆☆☆', '★★★★☆☆☆', '★★★★★☆☆', '★★★★★★☆', '★★★★★★★'];

type Tpl = [string, string, number];

const BASE: Record<CategoryId, Tpl[]> = {
  training: [
    ['{n} приседаний', '{n} squats', 10],
    ['{n} отжиманий', '{n} push-ups', 5],
    ['{n} мин прогулки', '{n} min walk', 5],
    ['{n} сек планки', '{n} sec plank', 15],
    ['{n} мин растяжки', '{n} min stretch', 3],
    ['{n} шагов', '{n} steps', 500],
    ['{n} берпи', '{n} burpees', 3],
    ['{n} мин бега', '{n} min run', 3],
    ['{n} мин йоги', '{n} min yoga', 4],
    ['{n} мин тренировки', '{n} min workout', 5],
    ['{n} подходов планки', '{n} plank sets', 1],
    ['{n} мин велосипеда', '{n} min cycling', 5],
    ['{n} подъёмов по лестнице', '{n} stair climbs', 2],
    ['{n} мин плавания', '{n} min swimming', 4],
    ['{n} отжиманий от стены', '{n} wall push-ups', 8]
  ],
  finance: [
    ['Отложить {n} ₽', 'Save {n} ₽', 50],
    ['Записать {n} траты', 'Log {n} expenses', 1],
    ['{n} мин финансового учёта', '{n} min money review', 5],
    ['Отказаться от {n} покупок', 'Skip {n} purchases', 1],
    ['{n} мин анализа бюджета', '{n} min budget analysis', 5],
    ['Проверить {n} подписки', 'Check {n} subscriptions', 1],
    ['Сравнить {n} цены', 'Compare {n} prices', 2],
    ['{n} мин про инвестиции', '{n} min on investing', 5],
    ['Найти {n} способа сэкономить', 'Find {n} ways to save', 1],
    ['План на {n} дней', 'Plan for {n} days', 1],
    ['Проверить {n} кэшбэка', 'Check {n} cashback offers', 1],
    ['{n} мин про налоги', '{n} min on taxes', 5],
    ['Отложить на {n} цели', 'Fund {n} goals', 1],
    ['Разобрать {n} чека', 'Sort {n} receipts', 2],
    ['{n} мин финансового чтения', '{n} min finance reading', 5]
  ],
  reading: [
    ['{n} страниц', '{n} pages', 5],
    ['{n} мин чтения', '{n} min reading', 10],
    ['{n} главы', '{n} chapters', 1],
    ['{n} статьи', '{n} articles', 1],
    ['{n} цитат в конспект', '{n} quotes noted', 2],
    ['{n} мин аудиокниги', '{n} min audiobook', 10],
    ['{n} страниц учебника', '{n} textbook pages', 5],
    ['{n} абзацев конспекта', '{n} note paragraphs', 2],
    ['{n} мин чтения вслух', '{n} min reading aloud', 5],
    ['Написать {n} строк рецензии', 'Write {n} review lines', 3],
    ['{n} стихотворения', '{n} poems', 1],
    ['{n} мин разбора текста', '{n} min text analysis', 5],
    ['{n} закладки с мыслью', '{n} annotated bookmarks', 1],
    ['{n} мин чтения на английском', '{n} min reading in English', 5],
    ['{n} пересказа главы', '{n} chapter retellings', 1]
  ],
  health: [
    ['{n} стаканов воды', '{n} glasses of water', 2],
    ['{n} мин на воздухе', '{n} min outdoors', 10],
    ['{n} глубоких вдохов', '{n} deep breaths', 5],
    ['{n} часов сна', '{n} hours of sleep', 7],
    ['{n} мин без экрана', '{n} min screen-free', 10],
    ['{n} мин медитации', '{n} min meditation', 5],
    ['{n} порций овощей', '{n} veg servings', 1],
    ['{n} мин зарядки', '{n} min mobility', 5],
    ['{n} минут без сахара', '{n} min sugar-free', 30],
    ['{n} подъёмов по лестнице', '{n} stair climbs', 2],
    ['{n} мин растяжки спины', '{n} min back stretch', 4],
    ['{n} приёмов пищи без спешки', '{n} unhurried meals', 1],
    ['{n} мин дневника самочувствия', '{n} min wellbeing journal', 4],
    ['{n} прогулки до сна', '{n} pre-sleep walks', 1],
    ['{n} мин гимнастики для глаз', '{n} min eye exercises', 3]
  ],
  study: [
    ['{n} мин учёбы', '{n} min study', 10],
    ['{n} новых слов', '{n} new words', 3],
    ['{n} задач', '{n} problems', 2],
    ['{n} мин курса', '{n} min of a course', 10],
    ['{n} конспектов', '{n} study notes', 1],
    ['{n} повторений', '{n} reviews', 5],
    ['{n} мин практики', '{n} min practice', 10],
    ['{n} страниц учебника', '{n} textbook pages', 5],
    ['{n} тестов', '{n} quizzes', 1],
    ['{n} мин проекта', '{n} min on a project', 10],
    ['{n} карточек Anki', '{n} Anki cards', 5],
    ['{n} мин разбора ошибок', '{n} min error review', 5],
    ['{n} схем и диаграмм', '{n} diagrams', 1],
    ['{n} мин объяснения вслух', '{n} min teaching aloud', 4],
    ['{n} строк кода', '{n} lines of code', 10]
  ]
};

function buildTasks(): Record<CategoryId, TaskDef[]> {
  const out = {} as Record<CategoryId, TaskDef[]>;
  for (const cat of CATS) {
    const list: TaskDef[] = [];
    BASE[cat].forEach((tpl, i) => {
      for (let d = 1; d <= 7; d++) {
        const n = Math.round(tpl[2] * MUL[d]);
        list.push({
          id: cat + '_' + i + '_' + d,
          cat,
          diff: d,
          cp: DIFF_CP[d],
          xp: DIFF_XP[d],
          min: DIFF_MIN[d],
          time: DIFF_TIME[d],
          asset: 6 + d * 6,
          ru: tpl[0].replace('{n}', n.toLocaleString('ru-RU')),
          en: tpl[1].replace('{n}', n.toLocaleString('en-US'))
        });
      }
    });
    out[cat] = list;
  }
  return out;
}

export const TASKS: Record<CategoryId, TaskDef[]> = buildTasks();
export const ALL_TASKS: TaskDef[] = CATS.flatMap((c) => TASKS[c]);
export const TASK_INDEX: Record<string, TaskDef> = Object.fromEntries(ALL_TASKS.map((t) => [t.id, t]));
export const TASK_COUNT = ALL_TASKS.length;

export const RANKS: Array<[number, string, string]> = [
  [1, 'Новичок', 'Novice'],
  [3, 'Странник', 'Wanderer'],
  [5, 'Ветеран', 'Veteran'],
  [8, 'Мастер', 'Master'],
  [12, 'Грандмастер', 'Grandmaster'],
  [15, 'Легенда', 'Legend']
];

export const MOODS = ['😢', '😐', '🙂', '😊', '🤩'];

export const HONESTY: Array<[string, string]> = [
  ['Приложение не проверяет тебя. Единственный судья — ты сам.', 'The app never checks on you. The only judge is yourself.'],
  ['Обмануть трекер легко. Но график в зеркале не перерисуешь.', 'Fooling a tracker is easy. You cannot redraw the chart in the mirror.'],
  ['Каждое «засчитано» без дела — акция, которую ты продал сам себе.', 'Every fake “done” is a share you sold to yourself.'],
  ['Честность — единственный множитель, который работает всегда.', 'Honesty is the only multiplier that always works.'],
  ['Лёгкая победа здесь стоит ноль. Настоящая — бесценна.', 'An easy win here is worth zero. A real one is priceless.'],
  ['Ты не соревнуешься с приложением. Ты строишь себя.', 'You are not competing with the app. You are building yourself.'],
  ['Пропущенный день не исчезает — он падает на графике. Как и в жизни.', 'A missed day does not vanish — it drops on the chart. Just like in life.'],
  ['Играй честно: дивиденды получаешь только ты.', 'Play honestly: you are the only one collecting dividends.']
];

export const MONTHS_NOM: Record<string, string[]> = {
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};

export const MONTHS_GEN: Record<string, string[]> = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};

export const WD: Record<string, string[]> = {
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
};

export const WD_FULL: Record<string, string[]> = {
  ru: ['Понедельник', 'Вторник', 'Среда', 'Четверник', 'Пятница', 'Суббота', 'Воскресенье'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
};
export const PACKS: Array<{ sku: string; icon: string; ru: string; en: string; price: number }> = [
  { sku: 'pack-fitness', icon: '💪', ru: 'Fitness & Body', en: 'Fitness & Body', price: 399 },
  { sku: 'pack-mind', icon: '🧠', ru: 'Mind & Learning', en: 'Mind & Learning', price: 399 },
  { sku: 'pack-career', icon: '💼', ru: 'Career & Money', en: 'Career & Money', price: 499 },
  { sku: 'pack-discipline', icon: '⚡', ru: 'Discipline & Focus', en: 'Discipline & Focus', price: 349 },
  { sku: 'pack-growth', icon: '🌱', ru: 'Personal Development', en: 'Personal Development', price: 349 },
  { sku: 'pack-challenges', icon: '🗓', ru: '30/60/90-day Challenges', en: '30/60/90-day Challenges', price: 199 }
];


export const CAMPAIGN = {
  title: ['Новый год. Новый человек.', 'New Year. New You.'],
  sub: ['Доказательства вместо обещаний.', 'Proof over promises.'],
  end: Date.UTC(2026, 11, 25),
  ladder: [
    { label: '15–24.12', price: 490 },
    { label: '25–31.12', price: 990 },
    { label: 'с 01.01', price: 1490 }
  ]
};
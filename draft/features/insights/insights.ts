import type { AppState, CategoryId } from '../../domain/types.ts';
import { CATS } from '../../domain/catalog.ts';
import { dayNow, dateOf, dayOfTs, parseDate } from '../../domain/time.ts';

export interface MonthPoint { key: string; label: string; pct: number }
export interface CatDelta { cat: CategoryId; cur: number; prev: number; deltaPct: number; share: number }
export interface GoalImpact { id: string; title: string; cat: string; score: number; note: [string, string] }
export interface HabitRetention { id: string; name: string; emoji: string; longest: number; current: number }
export interface Decline { cat: CategoryId; deltaPct: number; reason: [string, string] }
export interface CompareBlock { tasksPct: number; xpPct: number; prodPct: number; indexPp: number; trend: 'up' | 'flat' | 'down' }
export interface InsightsReport {
  windowDays: number;
  index: { start: number; end: number; deltaPct: number; best: MonthPoint | null; worst: MonthPoint | null; months: MonthPoint[] };
  categories: CatDelta[];
  goals: GoalImpact[];
  productive: { days: number; total: number; pct: number; avgGap: number };
  habits: HabitRetention[];
  declines: Decline[];
  compare: CompareBlock;
  narrative: Array<[string, string]>;
}

const MONTH_RU = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pct = (cur: number, prev: number): number => (prev > 0 ? ((cur - prev) / prev) * 100 : cur > 0 ? 100 : 0);
const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();

function seriesMap(s: AppState): Record<number, number> {
  const m: Record<number, number> = {};
  for (const e of s.asset.series) m[e.d] = e.v;
  return m;
}

function valAt(m: Record<number, number>, day: number): number {
  let v = 1000;
  for (const k of Object.keys(m)) {
    const d = Number(k);
    if (d <= day) v = m[d];
    else break;
  }
  return v;
}

function catCounts(s: AppState, from: number, to: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (let d = from; d <= to; d++) {
    const rec = s.days[String(d)];
    if (!rec || !rec.log) continue;
    for (const l of rec.log) out[l.c] = (out[l.c] || 0) + 1;
  }
  return out;
}

function xpSum(s: AppState, from: number, to: number): number {
  let n = 0;
  for (let d = from; d <= to; d++) n += (s.days[String(d)] || ({} as AppState['days'][string])).xp || 0;
  return n;
}

function prodDays(s: AppState, from: number, to: number): number[] {
  const out: number[] = [];
  for (let d = from; d <= to; d++) if ((s.days[String(d)] || ({} as AppState['days'][string])).done > 0) out.push(d);
  return out;
}

function habitRuns(history: Record<string, boolean>): { longest: number; current: number } {
  const days = Object.keys(history)
    .filter((k) => history[k] === true)
    .map((k) => parseDate(k))
    .filter((d): d is number => d !== null)
    .sort((a, b) => a - b);
  let longest = 0, run = 0, prev = -10;
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = d;
  }
  let current = 0;
  let d = dayNow();
  const has = (x: number) => days.includes(x);
  if (!has(d)) d--;
  while (has(d)) { current++; d--; }
  return { longest, current };
}

export function computeInsights(s: AppState, windowDays: 90 | 365): InsightsReport {
  const today = dayNow();
  const from = today - windowDays + 1;
  const prevTo = from - 1;
  const prevFrom = today - 2 * windowDays + 1;
  const m = seriesMap(s);

  const months: MonthPoint[] = [];
  let lastV = valAt(m, from - 1);
  let monthKey = '';
  let monthStart = lastV;
  const labels = s.lang === 'en' ? MONTH_EN : MONTH_RU;
  for (let d = from; d <= today; d++) {
    const v = m[d] !== undefined ? m[d] : lastV;
    const dt = dateOf(d);
    const key = dt.getUTCFullYear() + '-' + dt.getUTCMonth();
    if (key !== monthKey) {
      if (monthKey) months.push({ key: monthKey, label: labels[Number(monthKey.split('-')[1])], pct: monthStart ? ((lastV - monthStart) / monthStart) * 100 : 0 });
      monthKey = key;
      monthStart = lastV;
    }
    lastV = v;
  }
  if (monthKey) months.push({ key: monthKey, label: labels[Number(monthKey.split('-')[1])], pct: monthStart ? ((lastV - monthStart) / monthStart) * 100 : 0 });
  const start = valAt(m, from - 1);
  const end = valAt(m, today);
  const best = months.length ? months.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const worst = months.length ? months.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;

  const cur = catCounts(s, from, today);
  const prev = catCounts(s, prevFrom, prevTo);
  const totalCur = CATS.reduce((a, c) => a + (cur[c] || 0), 0);
  const categories: CatDelta[] = CATS.map((c) => ({
    cat: c,
    cur: cur[c] || 0,
    prev: prev[c] || 0,
    deltaPct: pct(cur[c] || 0, prev[c] || 0),
    share: totalCur ? Math.round(((cur[c] || 0) / totalCur) * 100) : 0
  })).sort((a, b) => b.cur - a.cur);

  const goals: GoalImpact[] = s.goals
    .filter((g) => g.status === 'done' && g.doneAt && dayOfTs(g.doneAt) >= from)
    .map((g): GoalImpact => {
      const doneDay = dayOfTs(g.doneAt);
      const ahead = g.deadline - doneDay;
      return {
        id: g.id,
        title: g.title,
        cat: g.cat,
        score: 30 + (ahead >= 0 ? 10 : 0),
        note: ahead >= 0
          ? ['закрыта за ' + ahead + ' дн. до дедлайна · +30 к индексу', 'closed ' + ahead + 'd before deadline · +30 index']
          : ['закрыта с опозданием на ' + (-ahead) + ' дн. · +30 к индексу', 'closed ' + (-ahead) + 'd late · +30 index']
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  for (const g of s.goals) {
    if (g.linked && g.status === 'active' && g.target > 0) {
      goals.push({ id: g.id, title: g.title, cat: g.cat, score: Math.round((g.progress / g.target) * 20), note: ['авто-прогресс ' + Math.round((g.progress / g.target) * 100) + '% тянет категорию', 'auto-progress ' + Math.round((g.progress / g.target) * 100) + '% drives the area'] });
    }
  }
  goals.sort((a, b) => b.score - a.score);

  const pd = prodDays(s, from, today);
  let gapSum = 0;
  for (let i = 1; i < pd.length; i++) gapSum += pd[i] - pd[i - 1];
  const productive = { days: pd.length, total: windowDays, pct: Math.round((pd.length / windowDays) * 100), avgGap: pd.length > 1 ? Math.round((gapSum / (pd.length - 1)) * 10) / 10 : 0 };

  const habits: HabitRetention[] = s.habits
    .map((h) => Object.assign({ id: h.id, name: h.name, emoji: h.emoji }, habitRuns(h.history)))
    .sort((a, b) => b.longest - a.longest);

  const declines: Decline[] = categories
    .filter((c) => c.prev >= 5 && c.deltaPct <= -20)
    .map((c) => ({
      cat: c.cat,
      deltaPct: c.deltaPct,
      reason: (s.cats[c.cat].lastDay || 0) < today - 3
        ? ['серия прервана больше 3 дней назад: верни минимум одной звёздочкой сложности ниже', 'streak broken for 3+ days: return with one star lower difficulty']
        : ['темп упал без паузы: вероятно, задания стали слишком дорогими по времени — снизи сложность на звезду', 'pace dropped without a pause: tasks likely got too time-costly — drop one star']
    }));

  const tasksCur = totalCur;
  const tasksPrev = CATS.reduce((a, c) => a + (prev[c] || 0), 0);
  const xpCur = xpSum(s, from, today);
  const xpPrev = xpSum(s, prevFrom, prevTo);
  const prodPrev = prodDays(s, prevFrom, prevTo).length;
  const idxCur = start ? ((end - start) / start) * 100 : 0;
  const pStart = valAt(m, prevFrom - 1);
  const pEnd = valAt(m, prevTo);
  const idxPrev = pStart ? ((pEnd - pStart) / pStart) * 100 : 0;
  const tasksPct = pct(tasksCur, tasksPrev);
  const compare: CompareBlock = {
    tasksPct,
    xpPct: pct(xpCur, xpPrev),
    prodPct: pct(pd.length, prodPrev),
    indexPp: Math.round((idxCur - idxPrev) * 10) / 10,
    trend: tasksPct >= 10 ? 'up' : tasksPct <= -10 ? 'down' : 'flat'
  };

  const narrative: Array<[string, string]> = [];
  narrative.push([
    'За ' + windowDays + ' дн. индекс прошёл путь ' + start + ' → ' + end + ' (' + (idxCur >= 0 ? '+' : '') + r1(idxCur) + '%).' +
    (best && best.pct > 0 ? ' Лучший месяц — ' + best.label + ' (+' + r1(best.pct) + '%).' : '') +
    (worst && worst.pct < 0 ? ' Самый тяжёлый — ' + worst.label + ' (' + r1(worst.pct) + '%): именно там цена пропусков видна на графике.' : ''),
    'Over ' + windowDays + 'd the index went ' + start + ' → ' + end + ' (' + (idxCur >= 0 ? '+' : '') + r1(idxCur) + '%).' +
    (best && best.pct > 0 ? ' Best month: ' + best.label + ' (+' + r1(best.pct) + '%).' : '') +
    (worst && worst.pct < 0 ? ' Hardest: ' + worst.label + ' (' + r1(worst.pct) + '%): that is where missed days show their price.' : '')
  ]);
  const lead = categories[0];
  if (lead && lead.cur > 0) narrative.push([
    'Точка роста — категория лидеров: ' + lead.share + '% всего прогресса периода. Сильнее всего ты стал(а) там, где действовал(а) чаще, а не там, где планировал(а).',
    'Growth center: leaders hold ' + lead.share + '% of the period progress. You got stronger where you acted more, not where you planned more.'
  ]);
  if (goals.length) narrative.push([
    'Цель с наибольшим влиянием: «' + goals[0].title + '» (' + goals[0].note[0] + '). Цели дают разовый скачок индекса, рутина — его удержание.',
    'Highest-impact goal: "' + goals[0].title + '" (' + goals[0].note[1] + '). Goals give index jumps; routine keeps them.'
  ]); else narrative.push([
    'За период не закрыто ни одной цели: индекс держится только на рутине. Это устойчивость, но без целей график не делает ступеней вверх.',
    'No goals closed in the period: the index rests on routine alone. That is stability, but without goals the chart never steps up.'
  ]);
  narrative.push([
    'Продуктивных дней ' + productive.days + ' из ' + productive.total + ' (' + productive.pct + '%). Средний разрыв между рабочими днями — ' + productive.avgGap + ' дн.' +
    (productive.avgGap > 2 ? ' Это главный источник просадок: пропуск стоит −6%, то есть дороже, чем кажется.' : ' Паузы короткие — серия и индекс успевают восстанавливаться.'),
    'Productive days: ' + productive.days + ' of ' + productive.total + ' (' + productive.pct + '%). Average gap between working days: ' + productive.avgGap + 'd.' +
    (productive.avgGap > 2 ? ' That is the main drawdown source: a miss costs −6%, more than it feels.' : ' Gaps are short — streak and index recover in time.'
  )]);
  if (habits.length) narrative.push([
    'Самая устойчивая привычка — «' + habits[0].name + '» (' + habits[0].longest + ' дн. подряд). Это твой рабочий шаблон: новые привычки строй по его образу — короче и легче.',
    'Most durable habit: "' + habits[0].name + '" (' + habits[0].longest + 'd in a row). That is your working template: build new habits shorter and lighter, in its image.'
  ]);
  for (const dcl of declines.slice(0, 2)) narrative.push([
    'Снижение: категория ' + dcl.cat + ' −' + r1(-dcl.deltaPct) + '% к прошлому периоду. Причина по данным: ' + dcl.reason[0] + '.',
    'Decline: area ' + dcl.cat + ' −' + r1(-dcl.deltaPct) + '% vs previous period. Data-backed reason: ' + dcl.reason[1] + '.'
  ]);
  const trendRu = compare.trend === 'up' ? 'ускорение' : compare.trend === 'down' ? 'замедление' : 'стабилизация';
  const trendEn = compare.trend === 'up' ? 'acceleration' : compare.trend === 'down' ? 'slowdown' : 'stabilization';
  narrative.push([
    'Сравнение с предыдущим периодом той же длины: заданий ' + (compare.tasksPct >= 0 ? '+' : '') + r1(compare.tasksPct) + '%, XP ' + (compare.xpPct >= 0 ? '+' : '') + r1(compare.xpPct) + '%, продуктивных дней ' + (compare.prodPct >= 0 ? '+' : '') + r1(compare.prodPct) + '%. Тренд: ' + trendRu + '.',
    'Vs the previous period of the same length: tasks ' + (compare.tasksPct >= 0 ? '+' : '') + r1(compare.tasksPct) + '%, XP ' + (compare.xpPct >= 0 ? '+' : '') + r1(compare.xpPct) + '%, productive days ' + (compare.prodPct >= 0 ? '+' : '') + r1(compare.prodPct) + '%. Trend: ' + trendEn + '.'
  ]);

  return {
    windowDays,
    index: { start, end, deltaPct: idxCur, best, worst, months },
    categories, goals, productive, habits, declines, compare, narrative
  };
}
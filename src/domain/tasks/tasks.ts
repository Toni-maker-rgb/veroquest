import { S, commit } from '../../app/app-state.ts';
import { TASKS, TASK_INDEX, MAX_ACTIVE, COOLDOWN, FAIL_PCT } from '../catalog.ts';
import { dayNow } from '../time.ts';
import { rng } from '../../security/validation/validation.ts';
import { assetAdd, assetDrop } from '../assets/assets.ts';
import { bumpStreak } from '../streaks/streaks.ts';
import { levelLoop, xpMult, coinMult } from '../progression/progression.ts';
import { ensureDay } from '../progression/daily.ts';
import { progressFromTask } from '../goals/goals.ts';
import { checkAch } from '../achievements/achievements.ts';
import type { CategoryId, TaskDef, Goal } from '../types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound, confetti } from '../../ui/components/feedback.ts';
import { rankName } from '../progression/progression.ts';

export function taskName(x: TaskDef): string {
  return S().lang === 'en' ? x.en : x.ru;
}

export function todayTasks(cat: CategoryId): TaskDef[] {
  const s = S();
  const pool = TASKS[cat].filter((x) => x.min <= s.level);
  if (!pool.length) return [];
  const off = s.reroll[cat] || 0;
  const seed = (dayNow() * 2654435761 + cat.charCodeAt(0) * 97 + off * 7919) >>> 0;
  const r = rng(seed);
  const arr = pool.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  const res = arr.slice(0, 4);
  if (s.quest && s.quest.cat === cat && s.quest.day === dayNow()) {
    const q = TASK_INDEX[s.quest.id];
    if (q && q.min <= s.level && !res.some((x) => x.id === q.id)) {
      res.unshift(q);
      if (res.length > 5) res.length = 5;
    }
  }
  return res;
}

export function isDone(x: TaskDef): boolean {
  const rec = S().tasks[x.id];
  return !!rec && rec.lastDay === dayNow();
}

export function acceptChallenge(cat: CategoryId, id: string): void {
  const s = S();
  const x = TASK_INDEX[id];
  if (!x) return;
  if (s.level < x.min) return void toast(L('🔒 Уровень слишком мал', '🔒 Level too low'), 'error');
  if (isDone(x)) return void toast(L('Уже выполнено', 'Already done'), 'error');
  if (s.active[id]) return void sound('tap');
  if (s.cooldown[id] && s.cooldown[id] > Date.now()) return void toast(L('⏳ Задание на откате', '⏳ Task on cooldown'), 'error');
  if (Object.keys(s.active).length >= MAX_ACTIVE) {
    sound('error');
    return void toast(L('⚠️ Максимум 5 активных вызовов', '⚠️ Maximum 5 active challenges'), 'error');
  }
  const now = Date.now();
  s.active[id] = { cat, start: now, deadline: now + x.time * 1000 };
  commit();
  sound('task');
  toast(L('⏱️ Вызов принят!', '⏱️ Challenge accepted!'), 'ice');
}

export interface ExecuteResult {
  ok?: boolean;
  err?: string;
  xp: number;
  cp: number;
  coins: number;
  asset: number;
  up: boolean;
  quest: boolean;
  touched: Goal[];
}

export function executeTask(cat: CategoryId, id: string): ExecuteResult {
  const empty: ExecuteResult = { xp: 0, cp: 0, coins: 0, asset: 0, up: false, quest: false, touched: [] };
  const s = S();
  const x = TASK_INDEX[id];
  if (!x) return { ...empty, err: 'not found' };
  if (isDone(x)) return { ...empty, err: L('Уже выполнено', 'Already done') };
  const today = dayNow();
  if (s.combo.day !== today) s.combo = { day: today, n: 0 };
  s.combo.n++;
  const c = s.cats[cat];
  const xm = xpMult();
  const cm = coinMult();
  const gainedXp = x.xp * xm;
  c.cp += x.cp;
  s.xp += gainedXp;
  c.done++;
  let coins = 0;
  while (c.cp >= 10) {
    c.cp -= 10;
    s.coins += cm;
    coins += cm;
  }
  c.streak = c.lastDay === today - 1 ? c.streak + 1 : c.lastDay === today ? c.streak : 1;
  c.lastDay = today;
  const rec = s.tasks[id] || (s.tasks[id] = { lastDay: 0, total: 0 });
  rec.lastDay = today;
  rec.total++;
  const day = ensureDay(today);
  day.done++;
  day.xp += gainedXp;
  day.log.unshift({ n: taskName(x), c: cat, x: gainedXp });
  if (day.log.length > 40) day.log.length = 40;
  const prev = s.days[String(today - 1)];
  if (prev && prev.crash) s.counters.comeback = true;
  assetAdd(x.asset, taskName(x), 'up');
  let quest = false;
  if (s.quest && s.quest.day === today && s.quest.id === id && !s.quest.done) {
    s.quest.done = true;
    s.coins += 6;
    s.xp += 30;
    s.counters.quests++;
    quest = true;
  }
  const up = levelLoop();
  bumpStreak();
  const touched = progressFromTask(cat);
  delete s.active[id];
  s.counters.challenges++;
  commit();
  return { ok: true, xp: gainedXp, cp: x.cp, coins, asset: x.asset, up, quest, touched };
}

export function completeChallenge(cat: CategoryId, id: string): void {
  const s = S();
  const ch = s.active[id];
  if (!ch) return void toast(L('Нет активного вызова', 'No active challenge'), 'error');
  const now = Date.now();
  if (now > ch.deadline) return failChallenges([id]);
  const elapsed = now - ch.start;
  const total = ch.deadline - ch.start;
  const ratio = elapsed / total;
  const bonus = ratio < 0.25 ? 1.5 : ratio < 0.5 ? 1.25 : 1;
  const res = executeTask(cat, id);
  if (res.err) {
    delete s.active[id];
    commit();
    toast(res.err, 'error');
    return;
  }
  let bonusXp = 0;
  if (bonus > 1) {
    bonusXp = Math.round(res.xp * (bonus - 1));
    s.xp += bonusXp;
    if (levelLoop()) res.up = true;
  }
  const fast = elapsed < Math.max(8000, total * 0.05);
  if (fast) s.counters.fast++;
  commit();
  sound('task');
  if (res.coins > 0) setTimeout(() => sound('coin'), 200);
  let msg = '+' + res.cp + ' CP · +' + (res.xp + bonusXp) + ' XP · 📈+' + res.asset;
  if (res.coins > 0) msg += ' · +' + res.coins + ' 🪙';
  if (bonusXp > 0) msg += ' ⚡';
  toast(msg, 'success');
  if (res.quest) setTimeout(() => toast(L('✨ Квест дня выполнен! +6 🪙 +30 XP', '✨ Daily quest done! +6 🪙 +30 XP'), 'gold'), 500);
  res.touched.forEach((g, i) => {
    if (g.status === 'active') setTimeout(() => toast(L('🎯 +1 к цели', '🎯 +1 to goal') + ' «' + g.title + '»', 'ice'), 800 + i * 350);
  });
  if (res.up) {
    setTimeout(() => {
      sound('level');
      confetti(110);
      toast(L('🎉 Новый уровень', '🎉 Level up') + ' ' + s.level + ' · ' + rankName(s.level), 'gold');
    }, 600);
  }
  if (fast) {
    setTimeout(
      () => toast(L('🪞 Быстрее ветра? Ты играешь не против приложения, а против себя.', '🪞 Faster than the wind? You play against yourself, not the app.'), 'mirror'),
      1400
    );
  }
  checkAch();
}

export function failChallenges(ids: string[]): void {
  const s = S();
  const now = Date.now();
  let n = 0;
  for (const id of ids) {
    const ch = s.active[id];
    if (!ch) continue;
    const x = TASK_INDEX[id];
    delete s.active[id];
    s.cooldown[id] = now + COOLDOWN;
    ensureDay(dayNow()).missed++;
    assetDrop(FAIL_PCT, x ? taskName(x) : '', 'fail');
    n++;
  }
  if (n) {
    commit();
    sound('crash');
    toast(L('⏰ Время вышло!', '⏰ Time is up!') + (n > 1 ? ' ×' + n : '') + ' · −' + FAIL_PCT + '% 📉', 'error');
  }
}

export function cancelChallenge(id: string): void {
  const s = S();
  if (!s.active[id]) return;
  delete s.active[id];
  commit();
  sound('tap');
  toast(L('Вызов отменён', 'Challenge cancelled'));
}

export function expireCheck(): boolean {
  const s = S();
  const now = Date.now();
  const dead: string[] = [];
  for (const id in s.active) if (s.active[id].deadline < now) dead.push(id);
  let changed = false;
  for (const id in s.cooldown) {
    if (s.cooldown[id] < now) {
      delete s.cooldown[id];
      changed = true;
    }
  }
  if (dead.length) {
    failChallenges(dead);
    return true;
  }
  if (changed) commit();
  return false;
}

export function reroll(cat: CategoryId): void {
  const s = S();
  if (s.coins < 2) {
    sound('error');
    return void toast(L('Недостаточно монет', 'Not enough coins'), 'error');
  }
  s.coins -= 2;
  s.reroll[cat] = (s.reroll[cat] || 0) + 1;
  commit();
  sound('coin');
  toast(L('Новый набор заданий', 'New task set'), 'ice');
}
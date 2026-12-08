import { S, commit } from '../../app/app-state.ts';
import { dayNow, dayOfTs } from '../time.ts';
import { uid, clamp } from '../../security/validation/validation.ts';
import { assetAdd } from '../assets/assets.ts';
import { levelLoop } from '../progression/progression.ts';
import { checkAch } from '../achievements/achievements.ts';
import type { Goal, GoalCategory, GoalFilter, GoalSort } from '../types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound, confetti } from '../../ui/components/feedback.ts';
import { showUndo } from '../../ui/components/feedback.ts';

export interface GoalDraft {
  title: string;
  cat: GoalCategory;
  target: number;
  unit: string;
  deadline: number;
  linked: boolean;
}

export function goalReward(g: Goal): { xp: number; coins: number } {
  const span = clamp(g.deadline - g.created || 30, 7, 120);
  return { xp: 40 + span * 2, coins: 4 + Math.floor(span / 10) };
}

export function createGoal(d: GoalDraft): Goal {
  const s = S();
  const g: Goal = {
    id: uid(),
    title: d.title,
    cat: d.cat,
    target: d.target,
    unit: d.unit,
    progress: 0,
    created: dayNow(),
    deadline: d.deadline,
    status: 'active',
    linked: d.linked && d.cat !== 'life',
    doneAt: 0,
    updatedAt: Date.now()
  };
  s.goals.unshift(g);
  commit();
  sound('task');
  toast(L('Цель поставлена', 'Goal set'), 'success');
  checkAch();
  return g;
}

export function updateGoal(id: string, d: GoalDraft): void {
  const g = S().goals.find((x) => x.id === id);
  if (!g) return;
  g.title = d.title;
  g.cat = d.cat;
  g.target = d.target;
  g.unit = d.unit;
  g.deadline = d.deadline;
  g.linked = d.linked && d.cat !== 'life';
  g.updatedAt = Date.now();
  if (g.status === 'active' && g.progress >= g.target) completeGoal(g);
  else {
    commit();
    toast(L('Цель обновлена', 'Goal updated'), 'success');
  }
}

export function completeGoal(g: Goal): void {
  if (g.status === 'done') return;
  const s = S();
  g.status = 'done';
  g.doneAt = Date.now();
  g.updatedAt = Date.now();
  g.progress = g.target;
  const r = goalReward(g);
  s.xp += r.xp;
  s.coins += r.coins;
  s.counters.goalsDone++;
  assetAdd(30, g.title, 'goal');
  const up = levelLoop();
  commit();
  sound('goal');
  confetti(130);
  toast(L('🏁 Цель достигнута', '🏁 Goal achieved') + ': «' + g.title + '» · +' + r.xp + ' XP +' + r.coins + ' 🪙', 'gold');
  if (up) setTimeout(() => toast(L('🎉 Новый уровень', '🎉 Level up') + ' ' + s.level, 'gold'), 900);
  checkAch();
}

export function goalProgress(id: string, delta: number): void {
  const g = S().goals.find((x) => x.id === id);
  if (!g || g.status !== 'active') return;
  const before = g.progress;
  g.progress = clamp(g.progress + delta, 0, g.target);
  if (g.progress === before) return;
  g.updatedAt = Date.now();
  if (delta > 0) {
    sound('coin');
    const pb = Math.floor((before / g.target) * 4);
    const pa = Math.floor((g.progress / g.target) * 4);
    if (pa > pb && g.progress < g.target) toast(L('🎯 Рубеж', '🎯 Milestone') + ' ' + pa * 25 + '% · «' + g.title + '»', 'ice');
  } else sound('tap');
  if (g.progress >= g.target) completeGoal(g);
  else commit();
  checkAch();
}

export function progressFromTask(cat: GoalCategory): Goal[] {
  const touched: Goal[] = [];
  for (const g of S().goals) {
    if (g.linked && g.cat === cat && g.status === 'active') {
      g.progress = Math.min(g.target, g.progress + 1);
      g.updatedAt = Date.now();
      touched.push(g);
      if (g.progress >= g.target) completeGoal(g);
    }
  }
  return touched;
}

export function extendGoal(id: string): void {
  const g = S().goals.find((x) => x.id === id);
  if (!g) return;
  g.deadline += 7;
  g.updatedAt = Date.now();
  commit();
  sound('tap');
  toast(L('Дедлайн продлён', 'Deadline extended'), 'ice');
}

export function moveGoal(id: string, dir: number): void {
  const s = S();
  const i = s.goals.findIndex((g) => g.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= s.goals.length) return;
  const tmp = s.goals[i];
  s.goals[i] = s.goals[j];
  s.goals[j] = tmp;
  s.prefs.gSort = 'manual';
  commit();
  sound('tap');
}

export function reorderGoal(fromId: string, toId: string): void {
  const s = S();
  const from = s.goals.findIndex((g) => g.id === fromId);
  const to = s.goals.findIndex((g) => g.id === toId);
  if (from < 0 || to < 0 || from === to) return;
  const [m] = s.goals.splice(from, 1);
  s.goals.splice(to, 0, m);
  s.prefs.gSort = 'manual';
  commit();
  sound('tap');
}

export function removeGoal(id: string): void {
  const s = S();
  const i = s.goals.findIndex((g) => g.id === id);
  if (i < 0) return;
  const rm = s.goals.splice(i, 1)[0];
  s.deleted[rm.id] = Date.now();
  commit();
  sound('tap');
  showUndo(L('Цель удалена', 'Goal deleted'), () => {
    S().goals.splice(Math.min(i, S().goals.length), 0, rm);
    delete S().deleted[rm.id];
    commit();
  });
}

export function bulkComplete(ids: string[]): number {
  let n = 0;
  for (const id of ids) {
    const g = S().goals.find((x) => x.id === id);
    if (g && g.status === 'active') {
      g.progress = g.target;
      completeGoal(g);
      n++;
    }
  }
  commit();
  return n;
}

export function bulkRemove(ids: string[]): void {
  const s = S();
  const removed: Array<{ i: number; g: Goal }> = [];
  s.goals.forEach((g, i) => {
    if (ids.includes(g.id)) removed.push({ i, g });
  });
  s.goals = s.goals.filter((g) => !ids.includes(g.id));
  const now = Date.now();
  for (const r of removed) s.deleted[r.g.id] = now;
  commit();
  sound('tap');
  showUndo(L('Удалено целей: ', 'Goals deleted: ') + removed.length, () => {
    const cur = S();
    for (const r of removed) {
      cur.goals.splice(Math.min(r.i, cur.goals.length), 0, r.g);
      delete cur.deleted[r.g.id];
    }
    commit();
  });
}

export function filterGoals(query: string, filter: GoalFilter, sort: GoalSort): Goal[] {
  const s = S();
  let gs = s.goals.slice();
  const q = query.trim().toLowerCase();
  const today = dayNow();
  if (filter === 'active') gs = gs.filter((g) => g.status === 'active' && g.deadline >= today);
  if (filter === 'done') gs = gs.filter((g) => g.status === 'done');
  if (filter === 'overdue') gs = gs.filter((g) => g.status === 'active' && g.deadline < today);
  if (q) gs = gs.filter((g) => g.title.toLowerCase().includes(q));
  if (sort === 'deadline') gs.sort((a, b) => a.deadline - b.deadline);
  if (sort === 'progress') gs.sort((a, b) => b.progress / b.target - a.progress / a.target);
  if (sort === 'new') gs.sort((a, b) => b.created - a.created);
  return gs;
}

export function goalDueLabel(g: Goal): { text: string; cls: string } {
  const today = dayNow();
  if (g.status === 'done') {
    return { text: '✓ ' + L('готово', 'done') + (g.doneAt ? ' · ' + dayOfTs(g.doneAt) : ''), cls: 'ok' };
  }
  if (g.deadline < today) {
    const n = today - g.deadline;
    return { text: L('просрочено на', 'overdue by') + ' ' + n, cls: 'late' };
  }
  if (g.deadline === today) return { text: L('дедлайн сегодня', 'due today'), cls: 'soon' };
  const n = g.deadline - today;
  return { text: '⏳ ' + n + ' ' + L('осталось', 'left'), cls: n <= 3 ? 'soon' : '' };
}
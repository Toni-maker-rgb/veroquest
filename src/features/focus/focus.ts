import { S, commit, notify } from '../../app/app-state.ts';
import { assetAdd } from '../../domain/assets/assets.ts';
import { levelLoop } from '../../domain/progression/progression.ts';
import { checkAch } from '../../domain/achievements/achievements.ts';
import type { PomoMode } from '../../domain/types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound } from '../../ui/components/feedback.ts';

export const POMO_DUR: Record<PomoMode, number> = { focus: 1500, break: 300, long: 900 };

export function setMode(mode: PomoMode): void {
  const p = S().pomo;
  p.mode = mode;
  p.dur = POMO_DUR[mode];
  p.left = p.dur;
  p.running = false;
  commit();
  sound('tap');
}

export function toggle(): void {
  const p = S().pomo;
  if (p.running) {
    p.running = false;
    p.left = Math.max(0, Math.round((p.endAt - Date.now()) / 1000));
    sound('tap');
  } else {
    p.running = true;
    p.endAt = Date.now() + p.left * 1000;
    sound('task');
  }
  commit();
}

export function reset(): void {
  const p = S().pomo;
  p.left = p.dur;
  p.running = false;
  commit();
  sound('tap');
}

export function tick(): boolean {
  const s = S();
  const p = s.pomo;
  if (!p.running) return false;
  p.left = Math.max(0, Math.round((p.endAt - Date.now()) / 1000));
  if (p.left > 0) {
    const el = document.getElementById('pomo-time');
    if (el) el.textContent = String(Math.floor(p.left / 60)).padStart(2, '0') + ':' + String(p.left % 60).padStart(2, '0');
    return false;
  }
  p.running = false;
  if (p.mode === 'focus') {
    s.counters.focus++;
    s.counters.focusMin += 25;
    s.xp += 10;
    assetAdd(6, '', 'focus');
    const up = levelLoop();
    commit();
    sound('goal');
    toast(L('🧠 Сессия завершена! +10 XP', '🧠 Session complete! +10 XP'), 'success');
    if (up) setTimeout(() => toast(L('🎉 Новый уровень', '🎉 Level up') + ' ' + s.level, 'gold'), 700);
    checkAch();
  } else {
    commit();
    sound('ice');
    toast(L('☕ Перерыв окончен', '☕ Break is over'), 'ice');
  }
  p.left = p.dur;
  notify();
  return true;
}

export function resumeAfterLoad(): void {
  const p = S().pomo;
  if (!p.running) return;
  if (p.endAt <= Date.now()) {
    p.running = false;
    p.left = p.dur;
  } else p.left = Math.round((p.endAt - Date.now()) / 1000);
}
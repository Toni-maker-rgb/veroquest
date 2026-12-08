import { S, commit } from '../../app/app-state.ts';
import { RANKS } from '../catalog.ts';

export function xpReq(level: number): number {
  return level <= 1 ? 0 : 60 * (level - 1) * (level - 1) + 40 * (level - 1);
}

export function xpPct(): number {
  const s = S();
  const a = xpReq(s.level);
  const b = xpReq(s.level + 1);
  return b > a ? Math.min(100, Math.round(((s.xp - a) / (b - a)) * 100)) : 100;
}

export function levelLoop(): boolean {
  const s = S();
  let up = false;
  while (s.xp >= xpReq(s.level + 1)) {
    s.level++;
    up = true;
  }
  if (up) commit();
  return up;
}

export function rankName(level: number): string {
  let r = RANKS[0];
  for (const x of RANKS) if (level >= x[0]) r = x;
  return S().lang === 'en' ? r[2] : r[1];
}

export function xpMult(): number {
  const s = S();
  const boost = s.boostUntil > Date.now();
  const ev = s.event && s.event.type === 'xp' && s.event.day === Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  return boost || ev ? 2 : 1;
}

export function coinMult(): number {
  const s = S();
  const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  return s.event && s.event.type === 'coins' && s.event.day === today ? 2 : 1;
}
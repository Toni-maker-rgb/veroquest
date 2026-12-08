import { getUi } from '../ui-state.ts';
import { uid } from '../../security/validation/validation.ts';
import { hasState, S } from '../../app/app-state.ts';
import type { ToastAction } from '../../domain/types.ts';

const actions: Record<string, () => void> = {};

export function toast(msg: string, type = '', action?: ToastAction): void {
  const ui = getUi();
  if (ui.locked) {
    ui.pendingToasts.push([msg, type]);
    return;
  }
  const box = document.getElementById('toasts');
  if (!box) return;
  while (box.children.length >= 4) box.firstElementChild?.remove();
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  const span = document.createElement('span');
  span.textContent = msg;
  span.style.flex = '1';
  el.appendChild(span);
  if (action) {
    const id = uid();
    actions[id] = action.fn;
    const b = document.createElement('button');
    b.className = 'toast-action';
    b.textContent = action.label;
    b.dataset.a = 'toast-act';
    b.dataset.tid = id;
    el.appendChild(b);
  }
  box.appendChild(el);
  const ttl = action ? 6500 : 3200;
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }, ttl);
}

export function showUndo(msg: string, fn: () => void): void {
  const label = hasState() && S().lang === 'en' ? 'Undo' : 'Отменить';
  toast(msg, '', { label, fn });
}

export function runToastAction(id: string): void {
  const fn = actions[id];
  delete actions[id];
  if (fn) fn();
}

export function flushToasts(): void {
  const ui = getUi();
  const p = ui.pendingToasts.splice(0, 4);
  p.forEach(([m, ty], i) => setTimeout(() => toast(m, ty), 300 + i * 450));
}

let actx: AudioContext | null = null;

export function sound(kind: string): void {
  if (!hasState()) return;
  const s = S();
  const ui = getUi();
  if (!s.sound || ui.locked) return;
  try {
    const Ctor = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext });
    const AC = Ctor.AudioContext || Ctor.webkitAudioContext;
    if (!AC) return;
    actx = actx || new AC();
    if (actx.state === 'suspended') void actx.resume();
    const t0 = actx.currentTime;
    const note = (f0: number, f1: number, at: number, dur: number, type: OscillatorType, vol: number) => {
      const ctx = actx as AudioContext;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.type = type;
      o.frequency.setValueAtTime(f0, t0 + at);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.start(t0 + at);
      o.stop(t0 + at + dur + 0.05);
    };
    if (kind === 'task') {
      note(523, 0, 0, 0.14, 'triangle', 0.06);
      note(659, 0, 0.08, 0.14, 'triangle', 0.06);
      note(784, 0, 0.16, 0.22, 'triangle', 0.06);
    } else if (kind === 'coin') note(988, 1319, 0, 0.18, 'square', 0.04);
    else if (kind === 'level') {
      note(523, 0, 0, 0.15, 'triangle', 0.06);
      note(659, 0, 0.1, 0.15, 'triangle', 0.06);
      note(784, 0, 0.2, 0.15, 'triangle', 0.06);
      note(1047, 0, 0.3, 0.4, 'triangle', 0.08);
    } else if (kind === 'goal') {
      note(659, 0, 0, 0.14, 'triangle', 0.06);
      note(784, 0, 0.1, 0.14, 'triangle', 0.06);
      note(1047, 0, 0.2, 0.14, 'triangle', 0.06);
      note(1319, 0, 0.3, 0.45, 'triangle', 0.08);
    } else if (kind === 'crash') note(220, 55, 0, 0.55, 'sawtooth', 0.05);
    else if (kind === 'error') note(240, 180, 0, 0.25, 'square', 0.045);
    else if (kind === 'ice') note(1400, 600, 0, 0.3, 'sine', 0.05);
    else note(880, 0, 0, 0.07, 'sine', 0.03);
  } catch {
    /* audio unavailable */
  }
}

interface Particle { x: number; y: number; vx: number; vy: number; g: number; rot: number; vr: number; c: string; s: number; life: number }

const FX: { parts: Particle[]; raf: number } = { parts: [], raf: 0 };
const COLORS = ['#5b6cff', '#8b5cf6', '#c855f7', '#39c6ff', '#2dd4a0', '#ffb020', '#ff6b5e'];

export function fxSize(): void {
  const cv = document.getElementById('fx') as HTMLCanvasElement | null;
  if (!cv) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function confetti(n = 90): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  fxSize();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 4 + Math.random() * 7;
    FX.parts.push({
      x: innerWidth / 2 + (Math.random() - 0.5) * 160,
      y: innerHeight * 0.32,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 4,
      g: 0.22,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      c: COLORS[i % COLORS.length],
      s: 4 + Math.random() * 5,
      life: 1
    });
  }
  if (!FX.raf) fxLoop();
}

function fxLoop(): void {
  const cv = document.getElementById('fx') as HTMLCanvasElement | null;
  if (!cv) {
    FX.raf = 0;
    return;
  }
  const x = cv.getContext('2d');
  if (!x) {
    FX.raf = 0;
    return;
  }
  x.clearRect(0, 0, innerWidth, innerHeight);
  FX.parts = FX.parts.filter((p) => p.life > 0 && p.y < innerHeight + 30);
  for (const p of FX.parts) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += p.g;
    p.vx *= 0.99;
    p.rot += p.vr;
    p.life -= 0.012;
    x.save();
    x.translate(p.x, p.y);
    x.rotate(p.rot);
    x.globalAlpha = Math.max(0, p.life);
    x.fillStyle = p.c;
    x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
    x.restore();
  }
  if (FX.parts.length) FX.raf = requestAnimationFrame(fxLoop);
  else {
    FX.raf = 0;
    x.clearRect(0, 0, innerWidth, innerHeight);
  }
}

const SNOW: { flakes: Array<{ x: number; y: number; r: number; v: number; w: number; s: number }>; raf: number } = { flakes: [], raf: 0 };

export function snowSize(): void {
  const cv = document.getElementById('snow') as HTMLCanvasElement | null;
  if (!cv) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  cv.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function snowStart(): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('snow');
  if (!cv) return;
  snowSize();
  SNOW.flakes = [];
  const n = Math.min(70, Math.floor(innerWidth / 14));
  for (let i = 0; i < n; i++) {
    SNOW.flakes.push({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight,
      r: 1 + Math.random() * 2.3,
      v: 0.3 + Math.random() * 0.8,
      w: Math.random() * 6.28,
      s: 0.4 + Math.random() * 0.9
    });
  }
  if (!SNOW.raf) snowLoop();
}

function snowLoop(): void {
  const cv = document.getElementById('snow') as HTMLCanvasElement | null;
  if (!cv) {
    SNOW.raf = 0;
    return;
  }
  const x = cv.getContext('2d');
  if (!x) {
    SNOW.raf = 0;
    return;
  }
  x.clearRect(0, 0, innerWidth, innerHeight);
  if (!document.hidden) {
    x.fillStyle = '#eef1ff';
    for (const f of SNOW.flakes) {
      f.y += f.v;
      f.w += 0.01 * f.s;
      f.x += Math.sin(f.w) * 0.4;
      if (f.y > innerHeight + 4) {
        f.y = -4;
        f.x = Math.random() * innerWidth;
      }
      x.globalAlpha = 0.3 + 0.45 * Math.abs(Math.sin(f.w));
      x.beginPath();
      x.arc(f.x, f.y, f.r, 0, 6.283);
      x.fill();
    }
    x.globalAlpha = 1;
  }
  SNOW.raf = requestAnimationFrame(snowLoop);
}
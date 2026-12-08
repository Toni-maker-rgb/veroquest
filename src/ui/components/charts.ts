import { getSeries } from '../../domain/assets/assets.ts';
import { S } from '../../app/app-state.ts';
import { CATS, META, WD } from '../../domain/catalog.ts';
import { dayNow, dateOf, wdIndex } from '../../domain/time.ts';
import { fmt, lang } from '../i18n.ts';

function init(cv: HTMLCanvasElement): { x: CanvasRenderingContext2D; w: number; h: number } | null {
  const w = cv.clientWidth || 300;
  const h = cv.clientHeight || 160;
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = w * dpr;
  cv.height = h * dpr;
  const x = cv.getContext('2d');
  if (!x) return null;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, w, h);
  return { x, w, h };
}

export function drawSpark(): void {
  const cv = document.getElementById('spark') as HTMLCanvasElement | null;
  if (!cv) return;
  const c = init(cv);
  if (!c) return;
  const { x, w, h } = c;
  const s = getSeries(14).map((p) => p.v);
  if (s.length < 2) return;
  const mn = Math.min(...s);
  const mx = Math.max(...s);
  const rg = mx - mn || 1;
  const px = (i: number) => 2 + (i / (s.length - 1)) * (w - 6);
  const py = (v: number) => h - 4 - ((v - mn) / rg) * (h - 9);
  x.beginPath();
  s.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))));
  x.lineTo(px(s.length - 1), h);
  x.lineTo(px(0), h);
  x.closePath();
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(45,212,160,.3)');
  g.addColorStop(1, 'rgba(45,212,160,0)');
  x.fillStyle = g;
  x.fill();
  x.beginPath();
  s.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))));
  x.strokeStyle = '#2dd4a0';
  x.lineWidth = 2;
  x.lineJoin = 'round';
  x.lineCap = 'round';
  x.stroke();
  const n = s.length;
  if (s[n - 1] < s[n - 2]) {
    x.beginPath();
    x.moveTo(px(n - 2), py(s[n - 2]));
    x.lineTo(px(n - 1), py(s[n - 1]));
    x.strokeStyle = '#ff4d6d';
    x.stroke();
  }
  x.beginPath();
  x.arc(px(n - 1), py(s[n - 1]), 2.6, 0, 6.283);
  x.fillStyle = s[n - 1] >= s[n - 2] ? '#2dd4a0' : '#ff4d6d';
  x.fill();
}

export function drawIndexChart(): void {
  const cv = document.getElementById('chart-index') as HTMLCanvasElement | null;
  if (!cv) return;
  const c = init(cv);
  if (!c) return;
  const { x, w, h } = c;
  const s = getSeries(S().prefs.range);
  if (s.length < 2) return;
  const pad = { l: 48, r: 12, t: 14, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const vals = s.map((p) => p.v);
  const mn = Math.min(...vals);
  const mx = Math.max(...vals);
  const span = mx - mn || 100;
  const lo = mn - span * 0.14;
  const hi = mx + span * 0.14;
  const rg = hi - lo || 1;
  const px = (i: number) => pad.l + (i / (s.length - 1)) * iw;
  const py = (v: number) => pad.t + ih - ((v - lo) / rg) * ih;

  x.strokeStyle = 'rgba(58,71,136,.32)';
  x.lineWidth = 1;
  x.font = '500 10px "JetBrains Mono", monospace';
  x.fillStyle = '#626c96';
  x.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = lo + (rg * i) / 4;
    const y = py(v);
    x.beginPath();
    x.moveTo(pad.l, y);
    x.lineTo(w - pad.r, y);
    x.stroke();
    x.fillText(fmt(v), pad.l - 7, y + 3);
  }
  x.textAlign = 'center';
  const step = Math.max(1, Math.floor(s.length / 7));
  s.forEach((p, i) => {
    if (i % step === 0 || i === s.length - 1) {
      const d = dateOf(p.d);
      x.fillText(d.getUTCDate() + '.' + String(d.getUTCMonth() + 1).padStart(2, '0'), px(i), h - 7);
    }
  });

  x.beginPath();
  s.forEach((p, i) => (i ? x.lineTo(px(i), py(p.v)) : x.moveTo(px(i), py(p.v))));
  x.lineTo(px(s.length - 1), pad.t + ih);
  x.lineTo(px(0), pad.t + ih);
  x.closePath();
  const g = x.createLinearGradient(0, pad.t, 0, pad.t + ih);
  g.addColorStop(0, 'rgba(45,212,160,.3)');
  g.addColorStop(0.6, 'rgba(91,108,255,.12)');
  g.addColorStop(1, 'rgba(91,108,255,0)');
  x.fillStyle = g;
  x.fill();

  x.lineWidth = 2.5;
  x.lineCap = 'round';
  x.lineJoin = 'round';
  for (let i = 1; i < s.length; i++) {
    x.beginPath();
    x.moveTo(px(i - 1), py(s[i - 1].v));
    x.lineTo(px(i), py(s[i].v));
    x.strokeStyle = s[i].v < s[i - 1].v ? '#ff4d6d' : '#2dd4a0';
    x.stroke();
  }
  s.forEach((p, i) => {
    if (!p.crash) return;
    x.beginPath();
    x.arc(px(i), py(p.v), 4.5, 0, 6.283);
    x.fillStyle = '#ff4d6d';
    x.fill();
    x.strokeStyle = '#0a0d18';
    x.lineWidth = 1.5;
    x.stroke();
  });
  const last = s[s.length - 1];
  x.beginPath();
  x.arc(px(s.length - 1), py(last.v), 4, 0, 6.283);
  x.fillStyle = '#2dd4a0';
  x.fill();
  x.textAlign = 'left';
  x.font = '700 11px "JetBrains Mono", monospace';
  x.fillStyle = '#eef1ff';
  x.fillText(fmt(last.v), Math.min(px(s.length - 1) + 8, w - 54), py(last.v) - 8);
}

export function drawDonut(): void {
  const cv = document.getElementById('chart-cats') as HTMLCanvasElement | null;
  if (!cv) return;
  const c = init(cv);
  if (!c) return;
  const { x, w, h } = c;
  const s = S();
  const vals = CATS.map((k) => s.cats[k].done);
  const total = vals.reduce((a, b) => a + b, 0);
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) / 2 - 10;
  const r = R * 0.62;
  if (!total) {
    x.beginPath();
    x.arc(cx, cy, R, 0, 6.283);
    x.arc(cx, cy, r, 0, 6.283, true);
    x.fillStyle = 'rgba(42,52,98,.6)';
    x.fill();
  } else {
    let a = -Math.PI / 2;
    CATS.forEach((k, i) => {
      const ang = (vals[i] / total) * 6.283;
      if (ang <= 0) return;
      x.beginPath();
      x.moveTo(cx, cy);
      x.arc(cx, cy, R, a, a + ang);
      x.closePath();
      x.fillStyle = META[k].color;
      x.fill();
      x.strokeStyle = '#0a0d18';
      x.lineWidth = 2.5;
      x.stroke();
      a += ang;
    });
    x.beginPath();
    x.arc(cx, cy, r, 0, 6.283);
    x.fillStyle = '#0a0d18';
    x.fill();
  }
  x.textAlign = 'center';
  x.fillStyle = '#eef1ff';
  x.font = '700 22px "JetBrains Mono", monospace';
  x.fillText(String(total), cx, cy + 2);
  x.fillStyle = '#626c96';
  x.font = '700 9px Manrope, sans-serif';
  x.fillText(lang() === 'en' ? 'TASKS' : 'ЗАДАНИЙ', cx, cy + 16);
}

export function drawWeek(): void {
  const cv = document.getElementById('chart-week') as HTMLCanvasElement | null;
  if (!cv) return;
  const c = init(cv);
  if (!c) return;
  const { x, w, h } = c;
  const s = S();
  const today = dayNow();
  const ds: number[] = [];
  for (let i = 6; i >= 0; i--) ds.push(today - i);
  const vals = ds.map((d) => (s.days[String(d)] ? s.days[String(d)].done : 0));
  const mx = Math.max(1, ...vals);
  const pad = { l: 28, r: 10, t: 18, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  x.strokeStyle = 'rgba(58,71,136,.3)';
  x.font = '500 10px "JetBrains Mono", monospace';
  x.fillStyle = '#626c96';
  x.textAlign = 'right';
  for (let i = 0; i <= 2; i++) {
    const v = Math.round((mx * i) / 2);
    const y = pad.t + ih - (v / mx) * ih;
    x.beginPath();
    x.moveTo(pad.l, y);
    x.lineTo(w - pad.r, y);
    x.stroke();
    x.fillText(String(v), pad.l - 6, y + 3);
  }
  const bw = (iw / 7) * 0.56;
  ds.forEach((d, i) => {
    const cx = pad.l + (iw * (i + 0.5)) / 7;
    const bh = (vals[i] / mx) * ih;
    const y = pad.t + ih - bh;
    const grad = x.createLinearGradient(0, y, 0, pad.t + ih);
    if (d === today) {
      grad.addColorStop(0, '#ffd88a');
      grad.addColorStop(1, '#ffb020');
    } else {
      grad.addColorStop(0, '#7d8bff');
      grad.addColorStop(1, '#5b6cff');
    }
    x.fillStyle = grad;
    const rr = Math.min(6, bw / 2);
    x.beginPath();
    x.moveTo(cx - bw / 2, pad.t + ih);
    x.lineTo(cx - bw / 2, y + rr);
    x.quadraticCurveTo(cx - bw / 2, y, cx - bw / 2 + rr, y);
    x.lineTo(cx + bw / 2 - rr, y);
    x.quadraticCurveTo(cx + bw / 2, y, cx + bw / 2, y + rr);
    x.lineTo(cx + bw / 2, pad.t + ih);
    x.closePath();
    x.fill();
    x.textAlign = 'center';
    x.fillStyle = '#939cc4';
    x.font = '700 10px Manrope, sans-serif';
    x.fillText(WD[lang()][wdIndex(d)], cx, h - 7);
    if (vals[i] > 0) {
      x.fillStyle = '#eef1ff';
      x.font = '700 10px "JetBrains Mono", monospace';
      x.fillText(String(vals[i]), cx, y - 4);
    }
  });
}

export function paintCharts(screen: string): void {
  if (screen === 'today') drawSpark();
  if (screen === 'assets') {
    drawIndexChart();
    drawDonut();
    drawWeek();
  }
}
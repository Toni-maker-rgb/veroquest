import { esc, clamp } from '../../security/validation/validation.ts';

const PATHS: Record<string, string> = {
  insights: '<path d="M5 20v-8M11 20V4M17 20v-5M3 20h18"/>',
  today: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/>',
  assets: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="m6.5 14.5 4-5 3.5 3 4.5-6"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/><circle cx="9" cy="14.5" r="1.1" fill="currentColor" stroke="none"/>',
  goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  profile: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.4-4 4.2-5.5 7.5-5.5s6.1 1.5 7.5 5.5"/>',
  sync: '<path d="M7 18a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19.5 11 3.5 3.5 0 0 1 18 18Z"/><path d="M12 13v6M9.5 16.5 12 19l2.5-2.5"/>'
};

export function icon(name: string): string {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATHS[name] || '') + '</svg>';
}

let logoN = 0;

export function logo(size: number): string {
  const id = 'lg' + ++logoN;
  return (
    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#5b6cff"/><stop offset=".6" stop-color="#c855f7"/><stop offset="1" stop-color="#ffb020"/></linearGradient></defs>' +
    '<path d="M16 2 29 12 16 30 3 12Z" fill="url(#' + id + ')" opacity=".92"/>' +
    '<path d="M6 15h6l2-5 4 9 2-4h6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  );
}

export function ring(size: number, r: number, pct: number, color: string, id: string): string {
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamp(pct, 0, 1));
  return (
    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + color + '"/><stop offset="1" stop-color="#c855f7"/></linearGradient></defs>' +
    '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="rgba(42,52,98,.85)" stroke-width="7"/>' +
    '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="url(#' + id + ')" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '" style="transition:stroke-dashoffset .6s cubic-bezier(.2,.7,.2,1)"/></svg>'
  );
}

export function bar(pct: number, cls = ''): string {
  return '<div class="bar"><div class="bar-fill ' + cls + '" style="width:' + clamp(pct, 0, 100) + '%"></div></div>';
}

export function empty(ico: string, text: string, cta = ''): string {
  return '<div class="card empty"><div class="e-ico">' + ico + '</div><div>' + esc(text) + '</div>' + cta + '</div>';
}

export function pill(text: string, cls = ''): string {
  return '<span class="pill ' + cls + '">' + text + '</span>';
}

export function badge(text: string, ok: boolean): string {
  return '<span class="' + (ok ? 'badge-ok' : 'badge-warn') + '">' + text + '</span>';
}

export function kv(k: string, v: string): string {
  return '<div class="kv"><span class="k">' + esc(k) + '</span><span class="v">' + v + '</span></div>';
}

export function sectionTitle(text: string, small = ''): string {
  return '<div class="section-title">' + text + (small ? ' <small>' + small + '</small>' : '') + '</div>';
}
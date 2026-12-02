/* ===== VEROQUEST · NY + PRO MODULE v3 (additive only, never touches #app html) ===== */
(function () {
'use strict';
if (window.__VQ_NY_V3__) return;
window.__VQ_NY_V3__ = true;
var PRO_KEY = 'veroquest.pro.v1', THEME_KEY = 'veroquest.theme.v1';
var PRO_PUB_JWK = { kty: 'EC', crv: 'P-256', x: 'REPLACE_X', y: 'REPLACE_Y' };

var css = document.createElement('style');
css.textContent = '.ny-garland{height:12px;margin:0 14px;background-image:radial-gradient(circle 3px at 10px 6px,#ff4d6d 0 3px,transparent 4px),radial-gradient(circle 3px at 30px 6px,#ffb020 0 3px,transparent 4px),radial-gradient(circle 3px at 50px 6px,#2dd4a0 0 3px,transparent 4px),radial-gradient(circle 3px at 70px 6px,#39c6ff 0 3px,transparent 4px);background-size:80px 12px;background-repeat:repeat-x;animation:vqtw 2.4s ease-in-out infinite}@keyframes vqtw{50%{opacity:.5}}#vq-snow{position:fixed;inset:0;z-index:70;pointer-events:none}.camp-card{border-color:rgba(255,176,32,.4)!important;background:linear-gradient(160deg,rgba(255,176,32,.10),rgba(200,85,247,.06) 60%,rgba(45,212,160,.05))!important}.camp-title{font-family:var(--disp);font-weight:800;font-size:15px;background:linear-gradient(120deg,#ffd88a,#e6b8ff 60%,#a9f0d9);-webkit-background-clip:text;background-clip:text;color:transparent}.pro-ladder{display:flex;gap:6px;flex-wrap:wrap}.pro-ladder span{font-family:var(--mono);font-size:10.5px;font-weight:700;padding:4px 8px;border-radius:9px;border:1px solid var(--line2);color:var(--mut)}.pro-ladder .now{border-color:rgba(255,176,32,.5);color:#ffd88a;background:rgba(255,176,32,.08)}body[data-theme="oled"]{--bg0:#000;--bg1:#05060a;--s1:#0a0d18;--s2:#0e1220;--s3:#12172a}@media (prefers-reduced-motion:reduce){#vq-snow{display:none}.ny-garland{animation:none}}';
document.head.appendChild(css);

try {
Object.assign(I18N.ru, { campTitle: 'Новый год. Новый человек.', campSub: 'Доказательства вместо обещаний. Pro по цене ранней птицы — до 24 декабря.', campUntil: 'до повышения цены', campCta: '🔥 Забрать Pro за 490 ₽', proTitle: 'Pro-лицензия', proFree: 'Бесплатно', proActive: 'Pro активен', proSku: 'Тип лицензии', proSince: 'Активирована', proActivate: '🔑 Активировать лицензию', proBuy: '🔥 Купить Pro', proCodePh: 'Вставь код лицензии VQPRO1.…', proOk: '🎉 Pro активирован', proBad: 'Код лицензии повреждён или не подписан', proNeed: 'Вставь код лицензии', proCsv: '📤 CSV-экспорт (Pro)', proYear: '🗓 Годовой отчёт (Pro)', proTheme: '🌑 OLED-тема (Pro)', proGate: 'Эта функция входит в Pro' });
Object.assign(I18N.en, { campTitle: 'New Year. New You.', campSub: 'Proof over promises. Early-bird Pro until Dec 24.', campUntil: 'until price rise', campCta: '🔥 Get Pro for 490 ₽', proTitle: 'Pro license', proFree: 'Free', proActive: 'Pro active', proSku: 'License type', proSince: 'Activated', proActivate: '🔑 Activate license', proBuy: '🔥 Buy Pro', proCodePh: 'Paste the VQPRO1.… license code', proOk: '🎉 Pro activated', proBad: 'License code is corrupted or unsigned', proNeed: 'Paste the license code', proCsv: '📤 CSV export (Pro)', proYear: '🗓 Year report (Pro)', proTheme: '🌑 OLED theme (Pro)', proGate: 'This feature is part of Pro' });
} catch (e) { console.warn('[VQ-NY] i18n', e); }

function lic() { try { return JSON.parse(localStorage.getItem(PRO_KEY) || 'null'); } catch (e) { return null; } }
function isPro() { var l = lic(); return !!(l && l.id); }
function b64uDec(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return b64dec(s); }
async function verifyLicense(code) {
var m = String(code).trim().match(/^VQPRO1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/); if (!m) throw new Error('bad');
var payload = b64uDec(m[1]), sig = b64uDec(m[2]);
var key = await subtle.importKey('jwk', PRO_PUB_JWK, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
if (!(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, payload))) throw new Error('bad');
var p = JSON.parse(new TextDecoder().decode(payload));
if (!p || !p.id || !p.sku) throw new Error('bad');
return p;
}
async function activateLicense(code) {
if (!subtle) { toast(t('proBad'), 'error'); return; }
try {
var p = await verifyLicense(code);
localStorage.setItem(PRO_KEY, JSON.stringify(p));
closeProDialog(); snd('goal'); burst(90); toast(t('proOk'), 'gold'); render();
} catch (e) { snd('error'); toast(t('proBad'), 'error'); }
}
function gate() { toast(t('proGate'), 'gold'); openProDialog(); }
function exportCSV() {
if (!isPro()) return gate();
var rows = [['date', 'tasks', 'xp', 'mood', 'notes', 'index']];
Object.keys(state.days).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) {
var x = state.days[d], e = state.asset.series.find(function (y) { return y.d === d; });
rows.push([dateStr(d), x.done || 0, x.xp || 0, x.mood == null ? '' : x.mood, (x.notes || []).length, e ? e.v : '']);
});
state.goals.forEach(function (g) { rows.push(['goal:' + g.id, g.title, g.status, g.progress + '/' + g.target, dateStr(g.deadline), '']); });
var csv = rows.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
a.download = 'veroquest-' + dateStr(dayNow()) + '.csv'; a.click();
setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000); toast(t('exported'), 'success');
}
async function shareYear() {
try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1500); })]); } catch (e) {}
var S = 1080, cv = document.createElement('canvas'); cv.width = S; cv.height = S; var x = cv.getContext('2d');
x.fillStyle = '#06070d'; x.fillRect(0, 0, S, S);
var glow = function (gx, gy, r, c) { var g = x.createRadialGradient(gx, gy, 0, gx, gy, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); };
glow(190, 150, 540, 'rgba(255,176,32,.16)'); glow(950, 230, 430, 'rgba(200,85,247,.14)'); glow(770, 990, 540, 'rgba(45,212,160,.10)');
x.strokeStyle = 'rgba(255,176,32,.4)'; x.lineWidth = 3; x.strokeRect(28, 28, S - 56, S - 56);
var tg = x.createLinearGradient(70, 0, 760, 0); tg.addColorStop(0, '#ffd88a'); tg.addColorStop(.55, '#e6b8ff'); tg.addColorStop(1, '#a9f0d9');
x.fillStyle = tg; x.font = '900 58px Unbounded, sans-serif'; x.fillText('VEROQUEST · YEAR', 70, 140);
x.fillStyle = '#8a93b8'; x.font = '700 26px Manrope, sans-serif'; x.fillText((state.lang === 'en' ? 'YEAR REPORT · ' : 'ГОДОВОЙ ОТЧЁТ · ') + t('indexTitle'), 74, 190);
x.fillStyle = '#eef1ff'; x.font = '800 42px Manrope, sans-serif'; x.fillText(state.name + ' · ' + rankName(state.level), 70, 290);
x.fillStyle = '#fff'; x.font = '700 130px "JetBrains Mono", monospace'; x.fillText(fmt(state.asset.value), 66, 470);
x.font = '700 34px Manrope, sans-serif';
x.fillStyle = '#ffb020'; x.fillText('🔥 ' + state.streak.best, 70, 560);
x.fillStyle = '#2dd4a0'; x.fillText('✅ ' + totalTasks(state), 300, 560);
x.fillStyle = '#c855f7'; x.fillText('🏁 ' + state.counters.goalsDone, 560, 560);
var bx = 70, by = 620, bw = S - 140, bh = 250, ser = getSeries(365).map(function (p) { return p.v; });
if (ser.length > 1) {
var mn = Math.min.apply(null, ser), mx = Math.max.apply(null, ser), rg = (mx - mn) || 1;
var px = function (i) { return bx + i / (ser.length - 1) * bw; }, py = function (v) { return by + bh - 8 - (v - mn) / rg * (bh - 24); };
x.beginPath(); ser.forEach(function (v, i) { i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v)); });
x.lineTo(px(ser.length - 1), by + bh); x.lineTo(px(0), by + bh); x.closePath();
var fg = x.createLinearGradient(0, by, 0, by + bh); fg.addColorStop(0, 'rgba(45,212,160,.30)'); fg.addColorStop(1, 'rgba(45,212,160,0)'); x.fillStyle = fg; x.fill();
x.lineWidth = 4; x.lineCap = 'round';
for (var i = 1; i < ser.length; i++) { x.beginPath(); x.moveTo(px(i - 1), py(ser[i - 1])); x.lineTo(px(i), py(ser[i])); x.strokeStyle = ser[i] < ser[i - 1] ? '#ff4d6d' : '#2dd4a0'; x.stroke(); }
x.fillStyle = '#5a6284'; x.font = '700 22px Manrope, sans-serif'; x.fillText('365 ' + t('daysM'), bx, by - 12);
}
var h = HONESTY[dayNow() % HONESTY.length], q = state.lang === 'en' ? h[1] : h[0];
x.fillStyle = '#c9b8e8'; x.font = 'italic 600 30px Manrope, sans-serif'; cardWrap(x, '«' + q + '»', 70, 952, S - 140, 40, 2);
x.fillStyle = '#5a6284'; x.font = '500 22px "JetBrains Mono", monospace'; x.fillText('Veroquest © 2026 · ' + dateStr(dayNow()) + ' · year report', 70, 1032);
x.fillStyle = tg; x.font = '800 26px Manrope, sans-serif'; x.textAlign = 'right'; x.fillText('#Veroquest', S - 70, 1032); x.textAlign = 'left';
var blob = await new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/png'); });
if (!blob) { toast(t('cardErr'), 'error'); return; }
var file = new File([blob], 'veroquest-year-' + dateStr(dayNow()) + '.png', { type: 'image/png' });
if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Veroquest', text: '⚔️ Veroquest · year report' }); toast(t('cardShared'), 'success'); }
else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'veroquest-year-' + dateStr(dayNow()) + '.png'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000); toast(t('cardSaved'), 'success'); }
snd('coin');
}

/* ---------- fragments ---------- */
function campHTML() {
return '<div class="card camp-card"><div class="camp-title">🎄 ' + t('campTitle') + '</div><div class="hint" style="margin:6px 0 8px">' + t('campSub') + '</div><div class="kv"><span class="k">' + t('campUntil') + '</span><span class="v mono" id="camp-cd">…</span></div><div class="set-row" style="margin-top:8px"><a class="btn gold" style="flex:1" target="_blank" rel="noopener" href="' + VQ_DONATE.boosty + '">' + t('campCta') + '</a><button class="btn ghost" style="flex:1" data-action="pro-open">' + (isPro() ? '⭐ ' + t('proActive') : '🔑 ' + t('proActivate')) + '</button></div></div>';
}
function proCardHTML() {
var l = lic();
return '<div class="card set-group" style="border-color:rgba(255,176,32,.4)"><div class="set-label" style="color:var(--amb)">⭐ ' + t('proTitle') + ' <span class="' + (isPro() ? 'badge-ok' : 'badge-warn') + '" style="margin-left:6px">' + (isPro() ? '✓ ' + t('proActive') : t('proFree')) + '</span></div>' +
(isPro() ? '<div class="kv"><span class="k">' + t('proSku') + '</span><span class="v">' + esc(l.sku) + '</span></div><div class="kv"><span class="k">' + t('proSince') + '</span><span class="v">' + fmtDate(dayOfTs(l.issued || Date.now()), true) + '</span></div>' : '<div class="hint">' + DL('Разовая лицензия: CSV-экспорт, годовой отчёт-карточка, OLED-тема и пакеты квестов. Без подписки и без серверов.', 'One-time license: CSV export, year report card, OLED theme and quest packs. No subscription, no servers.') + '</div><div class="pro-ladder"><span class="now">15–24.12 · 490 ₽</span><span>25–31.12 · 990 ₽</span><span>' + DL('с 01.01', 'from 01.01') + ' · 1490 ₽</span></div>') +
'<div class="set-row">' + (isPro() ? '' : '<button class="btn gold" style="flex:1" data-action="pro-open">🔑 ' + t('proActivate') + '</button><a class="btn primary" style="flex:1" target="_blank" rel="noopener" href="' + VQ_DONATE.boosty + '">' + t('proBuy') + '</a>') + '</div></div>';
}
function proRowHTML() {
var oled = (localStorage.getItem(THEME_KEY) || 'default') === 'oled';
return '<div class="set-row"><button class="btn ghost" data-action="csv-export">' + t('proCsv') + '</button><button class="btn ghost" data-action="share-year">' + t('proYear') + '</button><button class="btn' + (oled ? ' primary' : ' ghost') + '" data-action="theme-toggle">' + t('proTheme') + '</button></div>';
}
function openProDialog() {
closeProDialog();
var d = document.createElement('dialog'); d.className = 'modal'; d.id = 'vq-pro-dialog';
d.innerHTML = '<div class="modal-title">🔑 ' + t('proActivate') + '</div><div class="hint">' + DL('Код лицензии приходит после оплаты на Boosty. Вставь его целиком — проверка подписи выполняется офлайн на этом устройстве.', 'The license code arrives after payment on Boosty. Paste it whole — signature verification runs offline on this device.') + '</div><textarea class="code-box" id="pro-code" placeholder="' + t('proCodePh') + '"></textarea><div class="modal-actions"><button class="btn primary" data-action="pro-activate">' + t('proActivate') + '</button><button class="btn ghost" data-action="pro-close">' + t('cancel') + '</button></div>';
document.body.appendChild(d);
try { d.showModal(); } catch (e) {}
d.addEventListener('cancel', function (e) { e.preventDefault(); closeProDialog(); });
d.addEventListener('click', function (e) { if (e.target !== d) return; var r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeProDialog(); });
}
function closeProDialog() { var d = document.getElementById('vq-pro-dialog'); if (d) { try { d.close(); } catch (e) {} d.remove(); } }

/* ---------- additive injection after every app render ---------- */
function campTick() {
var el = document.getElementById('camp-cd'); if (!el) return;
var end = new Date('2026-12-25T00:00:00').getTime(), d = Math.max(0, end - Date.now());
if (!d) { el.textContent = state.lang === 'en' ? 'price 990 ₽' : 'цена 990 ₽'; return; }
el.textContent = Math.floor(d / 864e5) + (state.lang === 'en' ? 'd ' : 'д ') + Math.floor(d % 864e5 / 36e5) + (state.lang === 'en' ? 'h ' : 'ч ') + Math.floor(d % 36e5 / 6e4) + (state.lang === 'en' ? 'm' : 'м');
}
function inject() {
try {
var app = document.getElementById('app'); if (!app || !app.children.length) return;
document.body.dataset.theme = localStorage.getItem(THEME_KEY) || 'default';
var mw = app.querySelector('.main-wrap');
if (mw && !mw.querySelector('.ny-garland')) {
var g = document.createElement('div'); g.className = 'ny-garland'; g.setAttribute('aria-hidden', 'true');
mw.insertBefore(g, mw.querySelector('.main'));
}
var screen = app.querySelector('.screen'); if (!screen) return;
var scr = (typeof ui !== 'undefined') ? ui.screen : '';
if (scr === 'today' && !screen.querySelector('.camp-card')) {
var w = document.createElement('div'); w.innerHTML = campHTML();
var st = screen.querySelector('.streak-row');
if (st) screen.insertBefore(w.firstElementChild, st); else screen.appendChild(w.firstElementChild);
}
if (scr === 'profile') {
if (!screen.querySelector('#vq-pro-card')) {
var w2 = document.createElement('div'); w2.innerHTML = proCardHTML();
var card = w2.firstElementChild; card.id = 'vq-pro-card';
var sync = screen.querySelector('.card[data-action="nav-sync"]');
if (sync) screen.insertBefore(card, sync); else screen.appendChild(card);
}
if (!screen.querySelector('#vq-pro-row')) {
var w3 = document.createElement('div'); w3.innerHTML = proRowHTML();
var row = w3.firstElementChild; row.id = 'vq-pro-row';
var reset = screen.querySelector('[data-action="reset-open"]');
if (reset && reset.parentNode) reset.parentNode.insertBefore(row, reset);
}
}
campTick();
} catch (e) { console.warn('[VQ-NY] inject', e); }
}
var pend = false;
function scheduleInject() { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; inject(); }); }
try {
var appEl = document.getElementById('app');
if (appEl) new MutationObserver(scheduleInject).observe(appEl, { childList: true, subtree: true });
} catch (e) {}
setInterval(inject, 1500);
setInterval(campTick, 1000);
inject();

/* ---------- clicks ---------- */
document.addEventListener('click', function (e) {
var el = e.target.closest && e.target.closest('[data-action]'); if (!el) return;
var a = el.dataset.action;
try {
if (a === 'pro-open') { snd('tap'); openProDialog(); }
else if (a === 'pro-close') { closeProDialog(); }
else if (a === 'pro-activate') { var c = ((document.getElementById('pro-code') || {}).value || '').trim(); if (!c) { toast(t('proNeed'), 'error'); return; } activateLicense(c); }
else if (a === 'csv-export') { exportCSV(); }
else if (a === 'share-year') { if (!isPro()) return gate(); shareYear(); }
else if (a === 'theme-toggle') { if (!isPro()) return gate(); localStorage.setItem(THEME_KEY, (localStorage.getItem(THEME_KEY) || 'default') === 'oled' ? 'default' : 'oled'); snd('tap'); inject(); render(); }
} catch (err) { console.warn('[VQ-NY] click', err); }
});

/* ---------- snow ---------- */
var SNOW = { flakes: [], raf: 0, on: false };
function snowSize() { var cv = document.getElementById('vq-snow'); if (!cv) return; var dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cv.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); }
function snowLoop() {
var cv = document.getElementById('vq-snow'); if (!cv || !SNOW.on) { SNOW.raf = 0; return; }
var x = cv.getContext('2d'); x.clearRect(0, 0, innerWidth, innerHeight);
if (!document.hidden) {
x.fillStyle = 'rgba(238,241,255,.75)';
SNOW.flakes.forEach(function (f) {
f.y += f.v; f.w += .01 * f.s; f.x += Math.sin(f.w) * .4;
if (f.y > innerHeight + 4) { f.y = -4; f.x = Math.random() * innerWidth; }
x.globalAlpha = .35 + .45 * Math.abs(Math.sin(f.w)); x.beginPath(); x.arc(f.x, f.y, f.r, 0, Math.PI * 2); x.fill();
});
x.globalAlpha = 1;
}
SNOW.raf = requestAnimationFrame(snowLoop);
}
function snowStart() {
if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
var cv = document.getElementById('vq-snow');
if (!cv) { cv = document.createElement('canvas'); cv.id = 'vq-snow'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); }
snowSize(); SNOW.on = true; SNOW.flakes = [];
var n = Math.min(70, Math.floor(innerWidth / 14));
for (var i = 0; i < n; i++) SNOW.flakes.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1 + Math.random() * 2.4, v: .35 + Math.random() * .85, w: Math.random() * Math.PI * 2, s: .4 + Math.random() * .9 });
if (!SNOW.raf) snowLoop();
}
try { snowStart(); } catch (e) { console.warn('[VQ-NY] snow', e); }
window.addEventListener('resize', function () { try { snowSize(); } catch (e) {} });
})();
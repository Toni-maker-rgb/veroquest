import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert';

process.on('unhandledRejection', () => {}); // boot() умирает на DOM-заглушках — это ожидаемо

const html = fs.readFileSync('app/index.html', 'utf8');
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
if (!blocks.length) { console.error('FAIL: не найден инлайн-скрипт приложения'); process.exit(1); }
const code = blocks.sort((a, b) => b.length - a.length)[0];

const store = new Map();
const ls = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() };
const sandbox = {
  console,
  navigator: { userAgent: 'VQ-NodeTest' },
  location: { pathname: '/', search: '', href: 'http://test/', replace() {}, reload() {} },
  document: { addEventListener() {}, removeEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, setAttribute() {}, click() {} }), activeElement: null, hidden: false },
  window: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, innerWidth: 800, innerHeight: 600 },
  localStorage: ls,
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  TextEncoder, TextDecoder, btoa, atob,
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
};
sandbox.window.localStorage = ls;
const ctx = vm.createContext(sandbox);
vm.runInContext(code, ctx, { filename: 'app/index.html (inline)' });
const run = e => vm.runInContext(e, ctx);
const F = run('({xpReq,dateStr,parseDate,fnv64,mergeState,migrateV1,freshState,levelLoop,assetDrop,hashOf})');

let failed = 0;
const test = (name, fn) => { try { fn(); console.log('  OK  ' + name); } catch (e) { failed++; console.error('  FAIL ' + name + '\n       ' + e.message); } };

console.log('Veroquest: юнит-тесты ядра\n');

test('xpReq: кривая стартует с 0 и монотонно растёт', () => {
  assert.equal(F.xpReq(1), 0);
  assert.equal(F.xpReq(2), 100);
  for (let l = 2; l < 40; l++) assert.ok(F.xpReq(l + 1) > F.xpReq(l), 'уровень ' + l);
});

test('даты: dateStr/parseDate обратимы', () => {
  assert.ok(run('[1000, 20000, 21345].every(d => parseDate(dateStr(d)) === d)'));
  assert.match(F.dateStr(21345), /^\d{4}-\d{2}-\d{2}$/);
});

test('fnv64 и hashOf детерминированы', () => {
  assert.notEqual(F.fnv64('a'), F.fnv64('b'));
  assert.equal(F.hashOf({ a: 1, meta: null, security: null }), F.hashOf({ a: 1, meta: null, security: null }));
});

test('mergeState: монеты/серия по max, заметки дедуплицируются', () => {
  const r = run(`(() => {
    const a = freshState(), b = freshState();
    a.coins = 5; b.coins = 9;
    a.streak.best = 4; b.streak.best = 7;
    a.days[100] = {done:1,xp:10,missed:0,crash:false,mood:null,notes:[{id:'n1',text:'x',ts:1}],log:[],ts:1};
    b.days[100] = {done:2,xp:20,missed:0,crash:false,mood:null,notes:[{id:'n1',text:'x',ts:1},{id:'n2',text:'y',ts:2}],log:[],ts:2};
    const m = mergeState(a, b);
    return {coins: m.merged.coins, best: m.merged.streak.best, notes: m.merged.days[100].notes.length};
  })()`);
  assert.equal(r.coins, 9);
  assert.equal(r.best, 7);
  assert.equal(r.notes, 2);
});

test('migrateV1: старое сохранение переносится без потерь', () => {
  const r = run(`(() => {
    const p = {lang:'ru',playerName:'Тест',playerXP:250,playerBalance:3,onboardingComplete:true,soundEnabled:true,
      globalStreak:2,globalStreakBest:5,lastGlobalActivityDay:0,
      tasks:{tr1:{total:4,lastDay:0}},categories:{training:{stat:4,streak:1,lastDay:0,cp:2}},
      journal:[{id:'j1',date:'2026-01-05',text:'привет',mood:2}],achievements:{},pomodoroSessions:1,pomodoroMinutes:15};
    const s = migrateV1(p);
    return {name:s.name, xp:s.xp, coins:s.coins, legacy:s.counters.legacyTasks,
      notes:Object.values(s.days).reduce((a,x)=>a+x.notes.length,0)};
  })()`);
  assert.equal(r.name, 'Тест');
  assert.equal(r.xp, 250);
  assert.equal(r.coins, 3);
  assert.equal(r.legacy, 4);
  assert.equal(r.notes, 1);
});

test('индекс: assetDrop не опускает значение ниже 100', () => {
  const v = run(`(() => { state.asset.value = 150; state.asset.started = true; assetDrop(90, '', 'crash'); const v = state.asset.value; state.asset.value = 1000; return v; })()`);
  assert.equal(v, 100);
});

test('levelLoop: догоняет уровень по накопленному XP', () => {
  const r = run(`(() => { state.level = 1; state.xp = xpReq(5); const up = levelLoop(); const l = state.level; state.level = 1; state.xp = 0; return {up, l}; })()`);
  assert.equal(r.l, 5);
  assert.equal(r.up, true);
});

console.log('');
await (async () => {
  try {
    const r = await run(`(async () => { const env = await makeEnvelope(); const ok = await verifyEnv(env); env.data.coins = 999999; const bad = await verifyEnv(env); return {ok, bad}; })()`);
    assert.equal(r.ok, true);
    assert.equal(r.bad, false);
    console.log('  OK  подпись конверта: валидная проходит, подделка отклоняется');
  } catch (e) { failed++; console.error('  FAIL подпись конверта\n       ' + e.message); }
})();

console.log('');
if (failed) { console.error('Провалено тестов: ' + failed); process.exit(1); }
console.log('Все тесты ядра пройдены.');
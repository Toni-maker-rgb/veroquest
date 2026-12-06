import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert';

process.on('unhandledRejection', () => {});

const html = fs.readFileSync('app/index.html', 'utf8');
const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
if (!blocks.length) { console.error('FAIL: не найден инлайн-скрипт приложения'); process.exit(1); }
const code = blocks.sort((a, b) => b.length - a.length)[0];

const store = new Map();
const ls = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear()
};
const nul = () => null;
const elStub = () => ({
  style: {}, dataset: {},
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, removeChild() {}, remove() {}, setAttribute() {}, getAttribute: () => null,
  click() {}, focus() {}, getContext: () => null,
  addEventListener() {}, removeEventListener() {},
  querySelector: nul, querySelectorAll: () => [],
  children: [], firstElementChild: null, parentNode: null,
  getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
  innerHTML: '', textContent: '', value: ''
});
const sandbox = {
  console,
  navigator: { userAgent: 'VQ-NodeTest' },
  location: { pathname: '/', search: '', href: 'http://test/', replace() {}, reload() {} },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  document: {
    addEventListener() {}, removeEventListener() {},
    getElementById: nul, querySelector: nul, querySelectorAll: () => [],
    createElement: elStub, createTextNode: () => ({}),
    body: elStub(), head: elStub(), documentElement: elStub(),
    activeElement: null, hidden: false, fonts: null
  },
  window: {
    addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false }),
    devicePixelRatio: 1, innerWidth: 800, innerHeight: 600
  },
  localStorage: ls,
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  TextEncoder, TextDecoder, btoa, atob,
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }
};
sandbox.window.localStorage = ls;
const ctx = vm.createContext(sandbox);
try {
  vm.runInContext(code, ctx, { filename: 'app/index.html (inline)' });
} catch (e) {
  console.warn('  WARN boot в песочнице: ' + e.message + ' — тесты ядра продолжаются');
}
const run = e => vm.runInContext(e, ctx);
const HAS = n => run("typeof " + n + "==='function'");

let failed = 0;
const test = (n, f) => { try { f(); console.log('  OK  ' + n); } catch (e) { failed++; console.error('  FAIL ' + n + '\n       ' + e.message); } };

console.log('Veroquest: юнит-тесты ядра\n');

test('xpReq: кривая стартует с 0 и монотонно растёт', () => {
  assert.equal(run('xpReq(1)'), 0);
  assert.equal(run('xpReq(2)'), 100);
  for (let l = 2; l < 40; l++) assert.ok(run('xpReq(' + (l + 1) + ')') > run('xpReq(' + l + ')'), 'уровень ' + l);
});

test('даты: dateStr/parseDate обратимы', () => {
  assert.ok(run('[1000,20000,21345].every(d=>parseDate(dateStr(d))===d)'));
});

test('хэш: детерминирован и различает строки', () => {
  assert.ok(run("(typeof fnv64==='function'?fnv64:seal)('a')!==(typeof fnv64==='function'?fnv64:seal)('b')"));
  assert.ok(run("(typeof fnv64==='function'?fnv64:seal)('xyz')===(typeof fnv64==='function'?fnv64:seal)('xyz')"));
});

test('mergeState: монеты/рекорд по max, заметки дедуплицируются', () => {
  const r = run(`(()=>{const F=(typeof freshState==='function'?freshState:fresh);
    const a=F(),b=F();
    a.coins=5;b.coins=9;
    a.streak.best=4;b.streak.best=7;
    a.days[100]={done:1,xp:10,missed:0,crash:false,mood:null,notes:[{id:'n1',text:'x',ts:1}],log:[],ts:1};
    b.days[100]={done:2,xp:20,missed:0,crash:false,mood:null,notes:[{id:'n1',text:'x',ts:1},{id:'n2',text:'y',ts:2}],log:[],ts:2};
    const out=mergeState(a,b);const m=out.merged||out;
    return {coins:m.coins,best:m.streak.best,notes:m.days[100].notes.length};})()`);
  assert.equal(r.coins, 9);
  assert.equal(r.best, 7);
  assert.equal(r.notes, 2);
});

test('индекс: assetDrop не опускает значение ниже 100', () => {
  const v = run(`(()=>{state.asset.value=150;state.asset.started=true;assetDrop(90,'','crash');const v=state.asset.value;state.asset.value=1000;return v;})()`);
  assert.equal(v, 100);
});

test('levelLoop: догоняет уровень по накопленному XP', () => {
  const r = run(`(()=>{state.level=1;state.xp=xpReq(5);const up=levelLoop();const l=state.level;state.level=1;state.xp=0;return {up,l};})()`);
  assert.equal(r.l, 5);
  assert.equal(r.up, true);
});

if (HAS('b64u')) test('b64u/unb64u: кириллица и эмодзи переживают кодирование', () => {
  assert.equal(run("unb64u(b64u('Привет, Veroquest! 🎄'))"), 'Привет, Veroquest! 🎄');
});

if (HAS('makeLicense') && HAS('seal')) test('лицензия: подпись валидна, подделка отклоняется', () => {
  const codeStr = String(run("makeLicense('pro','Тест')"));
  const m = codeStr.match(/^VQPRO1\.([A-Za-z0-9_-]+)\.([a-f0-9]{16})$/);
  assert.ok(m, 'формат кода VQPRO1');
  assert.equal(run('seal(' + JSON.stringify(m[1]) + '+PRO_SECRET)'), m[2]);
  assert.notEqual(run('seal(' + JSON.stringify(m[1] + 'x') + '+PRO_SECRET)'), m[2]);
});

if (HAS('migrateV1')) test('migrateV1: старое сохранение переносится без потерь', () => {
  const r = run(`(()=>{const p={lang:'ru',playerName:'Тест',playerXP:250,playerBalance:3,onboardingComplete:true,soundEnabled:true,
    globalStreak:2,globalStreakBest:5,lastGlobalActivityDay:0,tasks:{tr1:{total:4,lastDay:0}},
    categories:{training:{stat:4,streak:1,lastDay:0,cp:2}},
    journal:[{id:'j1',date:'2026-01-05',text:'привет',mood:2}],achievements:{},pomodoroSessions:1,pomodoroMinutes:15};
    const s=migrateV1(p);
    return {name:s.name,xp:s.xp,coins:s.coins,legacy:s.counters.legacyTasks,
      notes:Object.values(s.days).reduce((a,x)=>a+x.notes.length,0)};})()`);
  assert.equal(r.name, 'Тест');
  assert.equal(r.xp, 250);
  assert.equal(r.coins, 3);
  assert.equal(r.legacy, 4);
  assert.equal(r.notes, 1);
});
await (async () => {
  if (fs.existsSync('tools/pro-key.json') && fs.existsSync('app/pro-pub.json')) {
    try {
      const nodeCrypto = await import('node:crypto');
      const keys = JSON.parse(fs.readFileSync('tools/pro-key.json', 'utf8'));
      const pub = JSON.parse(fs.readFileSync('app/pro-pub.json', 'utf8'));
      const payload = { id: 'Ltest', sku: 'pro', name: '', issued: Date.now() };
      const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
      const sig = nodeCrypto.sign('sha256', Buffer.from(body, 'utf8'), {
        key: nodeCrypto.createPrivateKey(keys.priv), dsaEncoding: 'ieee-p1363'
      }).toString('base64url');
      assert.equal(Buffer.from(sig, 'base64url').length, 64, 'сигнатура P1363 должна быть 64 байта');
      const pubKey = await nodeCrypto.webcrypto.subtle.importKey('jwk', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await nodeCrypto.webcrypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' }, pubKey,
        Buffer.from(sig, 'base64url'), Buffer.from(body, 'utf8'));
      assert.equal(ok, true, 'WebCrypto должен принять подпись генератора');
      console.log('  OK  ECDSA: подпись генератора проходит WebCrypto-проверку (P1363)');
    } catch (e) { failed++; console.error('  FAIL ECDSA-совместимость\n       ' + e.message); }
  } else {
    console.log('  —   ECDSA-тест пропущен (нет tools/pro-key.json локально)');
  }
})();
await (async () => {
  if (HAS('makeSyncCode')) {
    try {
      const sc = await Promise.resolve(run('makeSyncCode()'));
      assert.ok(/^VQ[34]\./.test(sc), 'префикс кода');
      if (sc.startsWith('VQ4.') && HAS('unb64u')) {
        const p = run('JSON.parse(unb64u(' + JSON.stringify(sc.slice(4)) + '))');
        assert.ok(p && p.cats && p.asset, 'код декодируется в аккаунт');
      }
      console.log('  OK  код синхронизации: создаётся и декодируется');
    } catch (e) { failed++; console.error('  FAIL код синхронизации\n       ' + e.message); }
  }
  if (HAS('makeEnvelope')) {
    try {
      const r = await run(`(async()=>{const env=await makeEnvelope();const ok=await verifyEnv(env);env.data.coins=999999;const bad=await verifyEnv(env);return {ok,bad};})()`);
      assert.equal(r.ok, true);
      assert.equal(r.bad, false);
      console.log('  OK  подпись конверта: валидная проходит, подделка отклоняется');
    } catch (e) { failed++; console.error('  FAIL подпись конверта\n       ' + e.message); }
  }
})();

console.log('');
if (failed) { console.error('Провалено тестов: ' + failed); process.exit(1); }
console.log('Все тесты ядра пройдены.');
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';

const QUIET = process.argv.includes('--quiet');
const log = (...a) => { if (!QUIET) console.log(...a); };
const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'public');

function walk(dir, ext) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (!ext || e.name.endsWith(ext)) out.push(p);
  }
  return out;
}

function ensureKey() {
  const KEYFILE = path.join(ROOT, 'tools', 'pro-key.json');
  let keys;
  if (fs.existsSync(KEYFILE)) keys = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
  else {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    keys = { pub: publicKey.export({ format: 'jwk' }), priv: privateKey.export({ format: 'pem', type: 'pkcs8' }) };
    fs.mkdirSync(path.dirname(KEYFILE), { recursive: true });
    fs.writeFileSync(KEYFILE, JSON.stringify(keys, null, 1));
    log('  KEY  создана пара ключей лицензий → tools/pro-key.json (приватный, не коммитить)');
  }
  const pub = { kty: keys.pub.kty, crv: keys.pub.crv, x: keys.pub.x, y: keys.pub.y };
  const licPath = path.join(SRC, 'security', 'licensing', 'licensing.ts');
  let src = fs.readFileSync(licPath, 'utf8');
  const MARK = /\/\*VQ_PUB_START\*\/[\s\S]*?\/\*VQ_PUB_END\*\//;
  if (!MARK.test(src)) { console.error('FAIL: нет маркеров VQ_PUB_START/END в licensing.ts'); process.exit(1); }
  const next = src.replace(MARK, '/*VQ_PUB_START*/' + JSON.stringify(pub) + '/*VQ_PUB_END*/');
  if (next !== src) fs.writeFileSync(licPath, next);
  return pub;
}

function compile() {
  const files = walk(SRC, '.ts');
  let n = 0;
  for (const file of files) {
    const rel = path.relative(SRC, file).replace(/\.ts$/, '.js');
    const dest = path.join(OUT, 'js', rel);
    const code = fs.readFileSync(file, 'utf8');
    let js;
    try {
      js = stripTypeScriptTypes(code, { mode: 'strip', sourceUrl: rel });
    } catch (e) {
      console.error('FAIL ' + path.relative(ROOT, file) + '\n     ' + e.message);
      process.exit(1);
    }
    js = js.replace(/(from\s+['"])(\.{1,2}\/[^'"]+?)\.ts(['"])/g, '$1$2.js$3');
    js = js.replace(/(import\s*\(\s*['"])(\.{1,2}\/[^'"]+?)\.ts(['"])/g, '$1$2.js$3');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, js);
    n++;
  }
  log('  TS   ' + n + ' модулей → public/js/');
  return n;
}

function copyStyles() {
  const dir = path.join(SRC, 'ui', 'styles');
  const files = walk(dir, '.css');
  fs.mkdirSync(path.join(OUT, 'css'), { recursive: true });
  for (const f of files) fs.copyFileSync(f, path.join(OUT, 'css', path.basename(f)));
  log('  CSS  ' + files.length + ' файлов → public/css/');
}

function icons() {
  const dir = path.join(OUT, 'icons');
  fs.mkdirSync(dir, { recursive: true });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b6cff"/><stop offset=".6" stop-color="#c855f7"/><stop offset="1" stop-color="#ffb020"/></linearGradient>' +
    '<radialGradient id="b" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#1b2145"/><stop offset="1" stop-color="#05060c"/></radialGradient></defs>' +
    '<rect width="512" height="512" rx="112" fill="url(#b)"/>' +
    '<g transform="translate(96 96) scale(10)"><path d="M16 2 29 12 16 30 3 12Z" fill="url(#g)" opacity=".94"/>' +
    '<path d="M6 15h6l2-5 4 9 2-4h6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  fs.writeFileSync(path.join(dir, 'icon.svg'), svg);
  const required = ['icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];
  const legacy = path.join(ROOT, 'app', 'icons');
  for (const f of required) {
    const dst = path.join(dir, f);
    const src = path.join(legacy, f);
    if (!fs.existsSync(dst) && fs.existsSync(src)) fs.copyFileSync(src, dst);
  }
  const missing = required.filter((f) => !fs.existsSync(path.join(dir, f)));
  if (missing.length) log('  ICON icon.svg создан; PNG отсутствуют: ' + missing.join(', ') + ' (сгенерируй в tools/og-image.html)');
  else log('  ICON icon.svg + 4 PNG на месте');
}

function stamp() {
  const jsFiles = walk(path.join(OUT, 'js'), '.js');
  const h = crypto.createHash('sha1');
  for (const f of jsFiles.sort()) h.update(fs.readFileSync(f));
  h.update(fs.readFileSync(path.join(OUT, 'css', 'app.css')));
  const build = h.digest('hex').slice(0, 8);
  const swSrc = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
  const next = swSrc.replace(/const CACHE_NAME = 'veroquest-v4-[^']*'/, "const CACHE_NAME = 'veroquest-v4-" + build + "'");
  if (next !== swSrc) fs.writeFileSync(path.join(ROOT, 'public', 'sw.js'), next);
  log('  SW   кэш veroquest-v4-' + build);
  return build;
}

const pub = ensureKey();
compile();
copyStyles();
icons();
const build = stamp();
log('\nСборка готова: public/  ·  ключ лицензий встроен  ·  build ' + build);
log('Публичный ключ: ' + JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x.slice(0, 10) + '…', y: pub.y.slice(0, 10) + '…' }));
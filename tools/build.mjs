import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'draft');
const OUT = path.join(ROOT, 'draft-public');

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
    console.log('  KEY  создана пара ключей → tools/pro-key.json (приватный, не коммитить)');
  }
  const pub = { kty: keys.pub.kty, crv: keys.pub.crv, x: keys.pub.x, y: keys.pub.y };
  const licPath = [
    path.join(SRC, 'security', 'licensing', 'licensing.ts'),
    path.join(ROOT, 'src', 'infrastructure', 'licensing', 'licensing.ts')
  ].find((p) => fs.existsSync(p));
  if (!licPath) {
    console.log('  KEY  пропущено: licensing.ts ещё не мигрирован');
    return pub;
  }
  const srcText = fs.readFileSync(licPath, 'utf8');
  const MARK = /\/\*VQ_PUB_START\*\/[\s\S]*?\/\*VQ_PUB_END\*\//;
  if (!MARK.test(srcText)) { console.error('FAIL: нет маркеров VQ_PUB_START/END в ' + licPath); process.exit(1); }
  const next = srcText.replace(MARK, '/*VQ_PUB_START*/' + JSON.stringify(pub) + '/*VQ_PUB_END*/');
  if (next !== srcText) fs.writeFileSync(licPath, next);
  console.log('  KEY  вшит в ' + path.relative(ROOT, licPath));
  return pub;
}

function compile() {
  const files = walk(SRC, '.ts');
  let n = 0;
  for (const file of files) {
    const rel = path.relative(SRC, file).replace(/\.ts$/, '.js');
    const dest = path.join(OUT, 'js', rel);
    let js = stripTypeScriptTypes(fs.readFileSync(file, 'utf8'), { mode: 'strip' });
    js = js.replace(/(from\s+['"])(\.{1,2}\/[^'"]+?)\.ts(['"])/g, '$1$2.js$3');
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, js);
    n++;
  }
  console.log('  TS   ' + n + ' модулей → draft-public/js/');
}

function copyStyles() {
  const dir = path.join(SRC, 'ui', 'styles');
  const files = walk(dir, '.css');
  fs.mkdirSync(path.join(OUT, 'css'), { recursive: true });
  for (const f of files) fs.copyFileSync(f, path.join(OUT, 'css', path.basename(f)));
  console.log('  CSS  ' + files.length + ' файлов → draft-public/css/');
}

ensureKey();
compile();
copyStyles();
console.log('Сборка черновика готова: draft-public/');
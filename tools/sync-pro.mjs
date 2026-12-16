import fs from 'node:fs';

const MARK = /\/\*VQ_PUB_START\*\/[\s\S]*?\/\*VQ_PUB_END\*\//;
const keys = JSON.parse(fs.readFileSync('tools/pro-key.json', 'utf8'));
const pub = JSON.stringify({ kty: keys.pub.kty, crv: keys.pub.crv, x: keys.pub.x, y: keys.pub.y });

/* 1. Один ключ — в оба модуля (продакшен app/ и новая сборка src/) */
for (const f of ['app/pro.js', 'draft/security/licensing/licensing.ts']) {
  if (!fs.existsSync(f)) { console.log('SKIP ' + f + ' (нет файла)'); continue; }
  const s = fs.readFileSync(f, 'utf8');
  if (!MARK.test(s)) { console.error('FAIL ' + f + ': нет маркеров VQ_PUB_START/END — замени файл целиком'); process.exit(1); }
  fs.writeFileSync(f, s.replace(MARK, '/*VQ_PUB_START*/' + pub + '/*VQ_PUB_END*/'));
  console.log('KEY  ' + f);
}

/* 2. app/index.html: подключаем pro.js, убираем мёртвые ссылки wave2/ny-pro */
const idx = 'app/index.html';
if (fs.existsSync(idx)) {
  let h = fs.readFileSync(idx, 'utf8');
  const before = h;
  h = h.replace(/[ \t]*<script src="(?:wave2|ny-pro)\.js"><\/script>[ \t]*\r?\n?/g, '');
  if (!/src="pro\.js"/.test(h)) {
    if (!/<\/body>/i.test(h)) { console.error('FAIL app/index.html: нет </body>'); process.exit(1); }
    h = h.replace(/<\/body>/i, '<script src="pro.js"></script>\n</body>');
  }
  if (h !== before) { fs.writeFileSync(idx, h); console.log('WIRE app/index.html → pro.js'); }
  else console.log('WIRE app/index.html уже подключён');
}

/* 3. app/sw.js: кэш r8, pro.js в precache, мёртвые записи убраны */
const sw = 'app/sw.js';
if (fs.existsSync(sw)) {
  let s = fs.readFileSync(sw, 'utf8');
  s = s.replace(/const CACHE_NAME = 'veroquest-v4-r\d+'/, "const CACHE_NAME = 'veroquest-v4-r8'");
  s = s.replace(/^[ \t]*'\.\/(?:wave2|ny-pro)\.js',?[ \t]*\r?\n/gm, '');
  s = s.replace(/^[ \t]*'\.\/pro-pub\.json',?[ \t]*\r?\n/gm, '');
  if (!/'\.\/pro\.js'/.test(s)) s = s.replace(/('\.\/index\.html',?)/, "$1\n  './pro.js',");
  fs.writeFileSync(sw, s);
  console.log('SW   app/sw.js → r8 + pro.js в precache');
}

console.log('\nСинхронизация завершена. Далее: node tools/audit-secrets.mjs');
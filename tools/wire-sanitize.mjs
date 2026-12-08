import fs from 'node:fs';

const idx = 'app/index.html';
let h = fs.readFileSync(idx, 'utf8');
if (!/src="sanitize\.js"/.test(h)) {
  if (!/<\/body>/i.test(h)) { console.error('FAIL: нет </body> в app/index.html'); process.exit(1); }
  h = h.replace(/<\/body>/i, '<script src="sanitize.js"></script>\n</body>');
  fs.writeFileSync(idx, h);
  console.log('WIRE app/index.html → sanitize.js');
} else console.log('WIRE app/index.html уже подключён');

const sw = 'app/sw.js';
let s = fs.readFileSync(sw, 'utf8');
s = s.replace(/const CACHE_NAME = 'veroquest-v4-r\d+'/, "const CACHE_NAME = 'veroquest-v4-r9'");
if (!/'\.\/sanitize\.js'/.test(s)) s = s.replace(/('\.\/index\.html',?)/, "$1\n  './sanitize.js',");
fs.writeFileSync(sw, s);
console.log('SW   app/sw.js → r9 + sanitize.js в precache');
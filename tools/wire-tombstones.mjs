import fs from 'node:fs';

const idx = 'app/index.html';
let h = fs.readFileSync(idx, 'utf8');
if (!/src="tombstones\.js"/.test(h)) {
  if (/src="sanitize\.js"/.test(h)) h = h.replace(/(<script src="sanitize\.js"><\/script>)/, '$1\n<script src="tombstones.js"></script>');
  else h = h.replace(/<\/body>/i, '<script src="tombstones.js"></script>\n</body>');
  fs.writeFileSync(idx, h);
  console.log('WIRE app/index.html → tombstones.js');
} else console.log('WIRE app/index.html уже подключён');

const sw = 'app/sw.js';
let s = fs.readFileSync(sw, 'utf8');
s = s.replace(/const CACHE_NAME = 'veroquest-v4-r\d+'/, "const CACHE_NAME = 'veroquest-v4-r10'");
if (!/'\.\/tombstones\.js'/.test(s)) s = s.replace(/('\.\/sanitize\.js',?)/, "$1\n  './tombstones.js',");
fs.writeFileSync(sw, s);
console.log('SW   app/sw.js → r10 + tombstones.js в precache');
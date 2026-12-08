import fs from 'node:fs';
import path from 'node:path';

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const files = walk('src').filter((f) => f.endsWith('.ts'));
if (!files.length) { console.error('Папка src пуста'); process.exit(1); }

let bad = 0;
for (const f of files) {
  const code = fs.readFileSync(f, 'utf8');
  const re = /(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g;
  let m;
  while ((m = re.exec(code))) {
    if (!fs.existsSync(path.resolve(path.dirname(f), m[1]))) {
      bad++;
      console.log('MISSING  ' + f.replace(/\\/g, '/') + '  ->  ' + m[1]);
    }
  }
}
if (bad) { console.error('\nНе хватает файлов: ' + bad); process.exit(1); }
console.log('Все импорты src/ разрешены (' + files.length + ' модулей).');
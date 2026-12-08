import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const LAYERS = ['app', 'domain', 'infrastructure', 'security', 'features', 'ui'];
fs.mkdirSync(SRC, { recursive: true });

let moved = 0, dup = 0, conflict = 0;

function mergeMove(fromDir, toDir) {
  for (const e of fs.readdirSync(fromDir, { withFileTypes: true })) {
    const s = path.join(fromDir, e.name);
    const d = path.join(toDir, e.name);
    if (e.isDirectory()) {
      fs.mkdirSync(d, { recursive: true });
      mergeMove(s, d);
      try { fs.rmdirSync(s); } catch { /* папка не пуста — остаётся */ }
      continue;
    }
    if (!e.name.endsWith('.ts')) continue;   // html/js/icons старого app/ не трогаем
    if (fs.existsSync(d)) {
      if (fs.readFileSync(s, 'utf8') === fs.readFileSync(d, 'utf8')) { fs.unlinkSync(s); dup++; }
      else { fs.renameSync(s, d + '.conflict'); conflict++; console.log('CONFLICT ' + path.relative(ROOT, d) + '.conflict'); }
    } else {
      fs.mkdirSync(path.dirname(d), { recursive: true });
      fs.renameSync(s, d);
      moved++;
      console.log('MOVE ' + path.relative(ROOT, s) + '  ->  ' + path.relative(ROOT, d));
    }
  }
}

for (const layer of LAYERS) {
  const from = path.join(ROOT, layer);
  if (!fs.existsSync(from) || !fs.statSync(from).isDirectory()) continue;
  mergeMove(from, path.join(SRC, layer));
  try { fs.rmdirSync(from); } catch { /* в app/ остались html/js — это нормально */ }
}

const rootMain = path.join(ROOT, 'main.ts');
if (fs.existsSync(rootMain)) {
  const d = path.join(SRC, 'main.ts');
  if (!fs.existsSync(d)) { fs.renameSync(rootMain, d); moved++; console.log('MOVE main.ts -> src/main.ts'); }
  else { fs.unlinkSync(rootMain); dup++; }
}

console.log('\nПеренесено: ' + moved + ' · дубликатов удалено: ' + dup + ' · конфликтов: ' + conflict);
if (conflict) console.log('Файлы .conflict разбери вручную: оставь версию из src/, лишнюю удали.');
else console.log('Раскладка сведена в src/. Старое приложение в app/ не затронуто.');
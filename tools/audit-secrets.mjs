import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

let bad = 0;
const ok = m => console.log('  OK  ' + m);
const warn = m => console.log('  WARN ' + m);
const fail = m => { bad++; console.error('  FAIL ' + m); };
const git = (...a) => spawnSync('git', a, { encoding: 'utf8' });
const lines = s => String(s || '').split(/\r?\n/);

const SECRETS = ['tools/pro-key.json', 'tools/last-license.txt', 'tools/licenses.csv'];
const MARK = /\/\*VQ_PUB_START\*\/([\s\S]*?)\/\*VQ_PUB_END\*\//;

console.log('Аудит секретов Veroquest\n');

/* 1. Индекс и текущий коммит */
const tracked = lines(git('ls-files').stdout);
const head = lines(git('ls-tree', '-r', 'HEAD', '--name-only').stdout);
let clean = true;
for (const s of SECRETS) {
  if (tracked.includes(s)) { fail('в индексе git: ' + s + '  →  git rm --cached ' + s); clean = false; }
  if (head.includes(s)) { fail('в коммите HEAD: ' + s); clean = false; }
}
if (clean) ok('индекс и HEAD чистые — секретов нет');

/* 2. Что реально на GitHub */
git('fetch', 'origin', '--quiet');
const rem = git('ls-tree', '-r', 'origin/main', '--name-only');
if (rem.status === 0) {
  const rf = lines(rem.stdout);
  let leak = false;
  for (const s of SECRETS) if (rf.includes(s)) { fail('на GitHub (origin/main): ' + s); leak = true; }
  if (!leak) ok('origin/main чистый — на GitHub секретов нет');
} else warn('origin/main недоступен (офлайн?) — проверь позже');

/* 3. .gitignore защищает от повторного попадания */
const gi = lines(fs.existsSync('.gitignore') ? fs.readFileSync('.gitignore', 'utf8') : '');
for (const s of SECRETS) {
  if (gi.some(l => l.trim() === s)) ok('.gitignore: ' + s);
  else fail('.gitignore не содержит ' + s);
}

/* 4. Диск: что нужно для работы, а что можно再生 */
const hasKey = fs.existsSync('tools/pro-key.json');
if (hasKey) ok('приватный ключ на диске — выдача лицензий возможна');
else fail('tools/pro-key.json отсутствует — восстанови из архива или прими новую пару');
if (fs.existsSync('tools/licenses.csv')) ok('журнал выдач на диске');
else warn('licenses.csv отсутствует (утрачен журнал; восстанови из холодного архива, если есть)');
if (!fs.existsSync('tools/last-license.txt')) ok('last-license.txt отсутствует — норма,再生 при выдаче');

/* 5. Согласованность ключей: продакшен app/pro.js и новая сборка src/ */
if (hasKey) {
  const keys = JSON.parse(fs.readFileSync('tools/pro-key.json', 'utf8'));
  for (const f of ['app/pro.js', 'draft/security/licensing/licensing.ts']) {
    if (!fs.existsSync(f)) continue;
    const m = fs.readFileSync(f, 'utf8').match(MARK);
    if (!m) { fail(f + ': нет маркеров VQ_PUB_START/END'); continue; }
    let pub = null;
    try { pub = JSON.parse(m[1]); } catch { /* null */ }
    if (pub && pub.x === keys.pub.x && pub.y === keys.pub.y) ok(f + ': ключ совпадает с парой');
    else fail(f + ': ключ НЕ совпадает с текущей парой → синхронизация (шаг 3)');
  }
}

/* 6. История — справка, не ошибка */
const hist = git('log', '--all', '--oneline', '--', ...SECRETS);
if (hist.status === 0 && hist.stdout.trim()) {
  console.log('\n  INFO история помнит старые коммиты с секретами:');
  console.log(lines(hist.stdout.trim()).map(l => '       ' + l).join('\n'));
  console.log('       Ключи ротированы — утёкшие коды невалидны, чистка истории не требуется.');
}

console.log('');
if (bad) { console.error('Проблем: ' + bad); process.exit(1); }
console.log('Аудит пройден.');
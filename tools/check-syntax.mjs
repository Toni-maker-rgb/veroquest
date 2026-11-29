import vm from 'node:vm';
import fs from 'node:fs';

const targets = [];
for (const f of ['index.html', 'app/index.html']) {
  if (!fs.existsSync(f)) continue;
  const html = fs.readFileSync(f, 'utf8');
  const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  blocks.forEach((m, i) => targets.push([f + ' [inline script #' + (i + 1) + ']', m[1]]));
}
for (const f of ['app/sw.js']) {
  if (fs.existsSync(f)) targets.push([f, fs.readFileSync(f, 'utf8')]);
}
if (fs.existsSync('app/manifest.json')) {
  try {
    JSON.parse(fs.readFileSync('app/manifest.json', 'utf8'));
    console.log('  OK  app/manifest.json — валидный JSON');
  } catch (e) {
    console.error('  FAIL app/manifest.json — ' + e.message);
    process.exit(1);
  }
}
let bad = 0;
for (const [name, code] of targets) {
  try {
    new vm.Script(code, { filename: name });
    console.log('  OK  ' + name);
  } catch (e) {
    bad++;
    console.error('  FAIL ' + name + '\n       ' + e.message);
  }
}
if (bad) {
  console.error('\nСинтаксических ошибок: ' + bad);
  process.exit(1);
}
console.log('\nВсе синтаксические проверки пройдены.');
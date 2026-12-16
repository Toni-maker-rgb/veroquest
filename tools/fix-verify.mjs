import fs from 'node:fs';

const jobs = [
  {
    file: 'app/pro.js',
    re: /b64uBytes\(m\[2\]\)\s*,\s*b64uBytes\(m\[1\]\)/,
    to: 'b64uBytes(m[2]),new TextEncoder().encode(m[1])'
  },
  {
    file: 'draft/security/licensing/licensing.ts',
    re: /b64uDec\(m\[2\]\) as BufferSource\s*,\s*b64uDec\(m\[1\]\) as BufferSource/,
    to: 'b64uDec(m[2]) as BufferSource, new TextEncoder().encode(m[1]) as BufferSource'
  },
  {
    file: 'tools/check-license.mjs',
    re: /const body = b64u\(m\[1\]\);/,
    to: "const body = Buffer.from(m[1], 'utf8');"
  }
];

let changed = 0, missing = 0;
for (const j of jobs) {
  if (!fs.existsSync(j.file)) { console.log('SKIP ' + j.file); continue; }
  const s = fs.readFileSync(j.file, 'utf8');
  if (j.re.test(s)) {
    fs.writeFileSync(j.file, s.replace(j.re, j.to));
    changed++;
    console.log('FIX  ' + j.file);
  } else if (s.includes('new TextEncoder().encode(m[1])') || s.includes("Buffer.from(m[1], 'utf8')")) {
    console.log('OK   ' + j.file + ' (уже исправлен)');
  } else {
    missing++;
    console.log('WARN ' + j.file + ': шаблон не найден');
  }
}
console.log('\nИсправлено: ' + changed + ' · не найдено: ' + missing);
if (missing) process.exit(1);
console.log('Контракт проверки приведён к контракту подписи (байты base64url-текста).');
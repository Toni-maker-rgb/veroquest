import fs from 'node:fs';
import path from 'node:path';

const BUDGET = Number(process.env.BUNDLE_BUDGET_BYTES || 600000);
const dir = path.join('dist', 'assets');
if (!fs.existsSync(dir)) { console.error('нет dist/assets — выполни npm run build'); process.exit(1); }
let total = 0;
for (const f of fs.readdirSync(dir)) if (f.endsWith('.js')) total += fs.statSync(path.join(dir, f)).size;
console.log('bundle js: ' + (total / 1024).toFixed(1) + ' KB (бюджет ' + (BUDGET / 1024).toFixed(0) + ' KB)');
if (total > BUDGET) { console.error('БЮДЖЕТ БАНДЛА ПРЕВЫШЕН'); process.exit(1); }
import fs from 'node:fs';

const SITE = 'https://veroquest.ru';
const IMG = SITE + '/assets/og-image.png';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const reKey = k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LD_APP = '<script type="application/ld+json">' + JSON.stringify({
  "@context": "https://schema.org", "@type": "SoftwareApplication",
  "name": "Veroquest", "alternateName": "Veroquest — честная RPG жизни",
  "applicationCategory": "LifestyleApplication", "applicationSubCategory": "Habit tracker",
  "operatingSystem": "Web, Android, iOS (PWA)", "url": SITE + "/",
  "description": "Offline-first трекер привычек и целей с индексом активов: пропущенный день честно роняет график. Данные только на устройстве.",
  "inLanguage": ["ru", "en"], "isAccessibleForFree": true, "softwareVersion": "4.0",
  "offers": [
    { "@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "RUB" },
    { "@type": "Offer", "name": "Pro — ранняя цена", "price": "490", "priceCurrency": "RUB", "validThrough": "2026-12-24" }
  ],
  "featureList": ["Индекс активов", "Серии и заморозки", "Цели и привычки", "Календарь с заметками и фотоотчётами", "Офлайн-режим", "Синхронизация устройств кодом", "PIN-защита"],
  "screenshot": IMG,
  "author": { "@type": "Organization", "name": "Veroquest Project" }
}) + '</script>';

const LD_FAQ = '<script type="application/ld+json">' + JSON.stringify({
  "@context": "https://schema.org", "@type": "FAQPage",
  "mainEntity": [
    { "@type": "Question", "name": "Это правда бесплатно? В чём подвох?", "acceptedAnswer": { "@type": "Answer", "text": "Подвоха нет. Ядро Veroquest бесплатно навсегда. Проект живёт с разовых Pro-лицензий и паков квестов, а не с подписок, рекламы или продажи данных. Все данные только на устройстве." } },
    { "@type": "Question", "name": "Что входит в Pro и сколько стоит?", "acceptedAnswer": { "@type": "Answer", "text": "Pro добавляет CSV-экспорт, годовой отчёт-карточку и OLED-тему. Цена: 490 ₽ до 24 декабря, 990 ₽ с 25 по 31 декабря, 1490 ₽ с 1 января. Разовая покупка, активация офлайн." } },
    { "@type": "Question", "name": "Где хранятся мои данные?", "acceptedAnswer": { "@type": "Answer", "text": "Только на вашем устройстве: localStorage и IndexedDB. Никаких серверов, облака и аналитик. Экспорт в JSON и перенос через код синхронизации." } },
    { "@type": "Question", "name": "Можно ли использовать офлайн?", "acceptedAnswer": { "@type": "Answer", "text": "Да, полностью. После первой загрузки приложение работает без интернета как установленное PWA и обновляется само." } }
  ]
}) + '</script>';

function patch(file, o) {
  let html = fs.readFileSync(file, 'utf8');
  const m = html.match(/<head[^>]*>/i);
  if (!m) { console.error('  FAIL ' + file + ': нет <head>'); process.exitCode = 1; return; }
  const at = m.index + m[0].length;
  const add = [];
  const setMeta = (attr, key, val) => {
    const re = new RegExp('<meta\\s+' + attr + '\\s*=\\s*["\']' + reKey(key) + '["\'][^>]*>', 'i');
    const tag = '<meta ' + attr + '="' + key + '" content="' + esc(val) + '">';
    if (re.test(html)) html = html.replace(re, tag); else add.push(tag);
  };
  if (!/<meta\s+charset/i.test(html)) add.push('<meta charset="UTF-8">');
  setMeta('name', 'viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
  html = html.replace(/<title>[\s\S]*?<\/title>\s*/gi, '');
  add.push('<title>' + esc(o.title) + '</title>');
  html = html.replace(/<meta\s+name\s*=\s*["']description["'][^>]*>\s*/gi, '');
  add.push('<meta name="description" content="' + esc(o.desc) + '">');
  setMeta('name', 'robots', o.robots);
  setMeta('name', 'theme-color', '#05060c');
  const canon = '<link rel="canonical" href="' + o.url + '">';
  if (/<link\s+rel=["']canonical["'][^>]*>/i.test(html)) html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, canon);
  else add.push(canon);
  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:site_name', 'Veroquest');
  setMeta('property', 'og:url', o.url);
  setMeta('property', 'og:title', o.title);
  setMeta('property', 'og:description', o.desc);
  setMeta('property', 'og:image', IMG);
  setMeta('property', 'og:image:width', '1200');
  setMeta('property', 'og:image:height', '630');
  setMeta('property', 'og:image:alt', 'Veroquest — индекс себя, серии и честный график действий');
  setMeta('property', 'og:locale', 'ru_RU');
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', o.title);
  setMeta('name', 'twitter:description', o.desc);
  setMeta('name', 'twitter:image', IMG);
  if (!/rel=["']apple-touch-icon["']/i.test(html)) add.push('<link rel="apple-touch-icon" href="' + o.icon + '">');
  if (!/application\/ld\+json/i.test(html)) { add.push(LD_APP); if (o.faq) add.push(LD_FAQ); }
  html = html.slice(0, at) + '\n' + add.join('\n') + '\n' + html.slice(at);
  fs.writeFileSync(file, html);
  console.log('  OK  ' + file + ' (добавлено тегов: ' + add.length + ')');
}

patch('index.html', {
  title: 'Veroquest — Новый год. Новый человек. | Честная RPG жизни',
  desc: 'Доказательства вместо обещаний. Индекс активов, серии и фотоотчёты вместо списков желаний. Бесплатно навсегда; Pro 490 ₽ до 24 декабря.',
  robots: 'index,follow', url: SITE + '/', icon: 'app/icons/icon-192.png', faq: true
});
patch('app/index.html', {
  title: 'Veroquest — приложение · честная RPG жизни',
  desc: 'Индекс себя, серии, цели, привычки, календарь и фотоотчёты. Работает офлайн, данные только на устройстве.',
  robots: 'noindex,follow', url: SITE + '/app/', icon: 'icons/icon-192.png', faq: false
});

fs.writeFileSync('robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + SITE + '/sitemap.xml\n');
console.log('  OK  robots.txt');
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + SITE + '/</loc><lastmod>' + today + '</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n');
console.log('  OK  sitemap.xml');
console.log('\nSEO-голова приведена в порядок. Дальше: og-image.png (шаг 2).');
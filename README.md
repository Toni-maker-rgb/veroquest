# Veroquest 4.0 — честная RPG жизни

Offline-first PWA. Прокачиваешь не персонажа, а себя: индекс активов, серии, цели, привычки,
календарь с заметками и фотоотчётами. Все данные — только на устройстве. Серверов нет. - Ни приложение, ни лендинг не грузят сторонних ресурсов: шрифты self-hosted (`app/fonts`, `public/fonts`, генерация `tools/fetch-fonts.mjs`). Cloudflare Web Analytics (cookieless, агрегаты) подключён **только на лендинге** и отсутствует в приложении — это явно указано в FAQ лендинга.

## Требования

Node.js **22.13+** (проверено на 26). Зависимостей нет: сборка использует встроенный
`node:module.stripTypeScriptTypes`, тесты — встроенный `node --test`.

## Команды

```bash
node tools/build.mjs      # src/*.ts → public/js/*.js + css + иконка + версия кэша SW
node tools/check.mjs      # синтаксис, манифест, ключ лицензий, сторож секретов
node --test tests/unit tests/integration tests/e2e
node tools/serve.mjs      # http://127.0.0.1:5500/
node tools/make-license.mjs pro "Имя покупателя"
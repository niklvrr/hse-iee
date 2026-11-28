# Cloud Edition — PARTIALLY COMPLETE

В коде добавлена отправка в очередь MCP для всех встроенных заданий. Writing отправляется по заданию, Speaking по отдельной записи, Reading и Listening с результатом всей секции. Сохранённые в браузере ответы копируются в историю после отправки. Публикация этой версии на Vercel не проверена.

Обновление 21 ноября 2026: в общий интерфейс добавлены 30 Reading, 15 разных Listening, 30 Writing и 30 Speaking секций и тридцать учебных полных вариантов. Сорок пять записей VOA воспроизводятся по сети с сайта источника. В 30 полных вариантах Reading/Writing/Speaking различаются, а 15 разных Listening используются по два раза. Ответы и записи сохраняются только в браузере на текущем устройстве; серверная облачная синхронизация и оценка этого нового контента не реализованы. Проверки ниже описывают исходную облачную миграцию 28 октября и не означают повторную проверку живых внешних интеграций после этого изменения.

28 октября 2026. Это миграция существующего проекта, не второй сайт. Локальные файлы/SQLite/7 упражнений/8 уроков/14-дневный план сохранены. **30 экзаменов не существовали и не созданы этой миграцией.**

## Реализовано в коде

| Область | Реализация |
|---|---|
| Frontend | Тот же React/Vite/Router, переключение local/cloud по auth endpoint. Next.js не вводился |
| Serverless | `api/index.ts`, `vercel.json`, SPA rewrites/security headers; cloud dependency graph без локального Store/SQLite |
| PostgreSQL | SQL migration под advisory lock, Drizzle SQL + pg pool, owner FK/индексы, ревизии/история/конфликты/idempotency |
| Telegram | Официальный OIDC code + S256/state/browser binder/nonce/JWKS RS256, HttpOnly/Secure cookies, CSRF, expiry/rolling refresh, logout |
| Storage | S3 private prefixes, exact size/MIME/SHA256 POST policy, owner-scoped signed reads, квоты, delete и cleanup CLI |
| MCP | Stateless Streamable HTTP `/api/mcp` с owner-scoped bearer token; выдача ожидающих заданий всех навыков, промпта и временной ссылки на аудио, приём валидированного отчёта |
| Speaking | MediaRecorder, до 180 сек, IndexedDB backup остановленной записи, direct upload/retry. Только текстовая оценка транскрипта, fluency/pronunciation не выдумываются |
| Проверка | Внешний агент пользователя оценивает работу; сервер не вызывает OpenAI API и не расходует подписку пользователя |
| Агенты | Scoped/revocable 24h tokens, authenticated pending export/status/import, CLI JSON/Markdown/audio SHA256; local CLI сохранён |
| Перенос | Dry-run по умолчанию; local integrity+backup, additive idempotent batches, попытки/история/jobs/оценки/reviews/привязанное audio; отчёт, SQLite не удаляется |
| Mobile/PWA | Нижняя навигация, safe areas/touch sizes, Reading font/notes, manifest/icons/serviceworker/public theory offline/update notification; приватные API не кэшируются |
| Sync | Namespaced IndexedDB, offline PUT outbox, последовательная синхронизация в открытом приложении после online, conflict history вместо LWW |
| CI | GitHub workflow: typecheck/lint/unit/real-PG integration/build/local+cloud E2E и отдельный красный strict content release gate |

## Неподключённые внешние интеграции

- **Neon**: production-сборка применила schema 1, `/api/health` ответил 200. Вход и сохранение реального студенческого ответа ещё не проверены.
- **S3**: код AWS SDK/политики реализованы; реальные AWS CORS/IAM/checksums/deletion не проверены. В тестах storage mock.
- **Telegram**: JWT/OIDC lifecycle проверяется локальным JWKS/mock token endpoint. Production сообщает `telegramConfigured:false`: Client ID/Secret ещё не заданы, живой callback не проверен.
- **MCP-клиент студента**: живое подключение внешнего агента и качество его оценок пока не проверены. Клиенту нужен Streamable HTTP с bearer header и способность прочитать аудио для акустической оценки.
- **ChatGPT plan**: две указанные Help-ссылки вернули 403; доступный публичный onboarding/scopes для этого независимого приложения не подтверждён. Нет фиктивных OAuth endpoints/кнопок и нет extraction cookies.
- **Vercel/GitHub**: MCP-код опубликован на `https://hse-iee.vercel.app`; health 200, GET MCP 405, POST MCP без токена 401. Подключение реального внешнего агента ожидает Telegram-настройку.

## Оставшиеся обязательные требования

1. Реальные credentials, живой end-to-end smoke всех сервисов, публичный HTTPS deployment и проверка Preview/Production isolation.
2. Ещё 17 полных вариантов, 2 разных Listening-секции и 6 проверенных записей, подтверждение актуального формата экзамена и оставшийся контент исходной версии.
3. Полноценный offline-first cold start приватных попыток/экзаменов. Сейчас после reload без сети доступна только заранее закэшированная публичная теория; уже открытые ответы сохраняются локально.
4. Автоматическая транскрипция и акустическая оценка на сервере не реализованы. Они зависят от возможностей внешнего агента пользователя; если он не слышит аудио, соответствующие критерии остаются без оценки.
5. Фоновая очередь серверной ИИ-проверки не нужна для текущего MCP-потока.
6. Большие экспорты/полный cloud backup+restore, object backup/PITR: требуется провайдерская настройка. Автоимпорт PDF/непривязанных исторических аудио и большие migration batches >1 MB не поддерживаются.
7. Multipart resumable upload и серверное декодирование фактической длительности; проверяется browser-declared duration + bytes/header/hash, не полный audio decoder.
8. Реальные iOS Safari/Android, звонки/lock/виртуальная клавиатура, OS install/update PWA, полноэкранный Writing, reading scroll/bookmarks, синхронизация заметок.
9. Lighthouse 90+/полный accessibility/performance/load/security аудит, мониторинг/alerts в аккаунтах.
10. Полная нормализация всех сущностей из нового ТЗ: answers/transcripts/content snapshot остаются JSON/полями attempts, analytics вычисляется. RLS отдельно не настроен; API ownership и composite FK протестированы.

## Команды и проверка

`npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`.

Cloud tests: `DATABASE_TEST_URL=<isolated-test-postgres> npm test` и `npm run test:cloud:e2e`. Helpers создают/удаляют **только собственную случайную schema**, не public и не production. Test-only login/upload routes существуют только в `tests/helpers/cloud-server.ts`, не импортируются Vercel API и исключены из deployment.

Наличие тестового входа не считается проверкой настоящего Telegram consent flow. Наличие manifest не считается подтверждением OS-install на iPhone.

## Фактические результаты QA

macOS arm64, Node 26.11.1, отдельный временный PostgreSQL на loopback, данные исходной локальной базы не используются для cloud tests.

| Проверка | Результат |
|---|---|
| `npm run build` | PASS: TypeScript, Vite, ESM cloud handler; 16 cloud source files, без local Store/SQLite |
| `npm run lint` | PASS |
| `DATABASE_TEST_URL=... npm test` | PASS: 42 теста / 4 файла, включая MCP на реальной изолированной PostgreSQL |
| `npm run test:e2e` | PASS: 8 локальных сценариев, SQLite/файлы/ручной импорт сохранены |
| `DATABASE_TEST_URL=... npm run test:cloud:e2e` | PASS: 6 облачных браузерных сценариев на изолированной PostgreSQL |
| `node --check dist/web/sw.js` | PASS: production service worker с build-specific revision и precache статических chunks |
| `npm run content:validate -- --practice-only` | PASS: 7 существующих упражнений |
| `npm run content:validate` | FAIL ожидаемо: в исходной облачной проверке 0/30; текущий объём 30 полных вариантов и 15 разных Listening-секций / 45 записей ещё не достигнут |
| `npm run agent:validate` | PASS: локальная целостность |
| `npm run migrate:local-to-cloud` | PASS dry-run; реальный перенос пользовательских данных в облако не запускался |
| `npm run db:migrate` дважды в отдельной тестовой schema | PASS: первый запуск применил schema 1, второй подтвердил already applied |
| `npm audit` | PASS: 0 известных уязвимостей после закрепления AWS OIDC provider 3.1.2 |

Изолированный SQL + mock boundary — не доказательство работоспособности Neon/AWS/Telegram/MCP-клиента в ваших аккаунтах. Lighthouse и настоящие мобильные устройства не проверены.

После проверки временный PostgreSQL-кластер агента остановлен. Пользовательская PostgreSQL на стандартном порту и исходная SQLite не удалялись и не заменялись.

## Финальное подключение оператором

1. Заполнить server-only env по `.env.example` (не присылать секреты в чат).
2. Neon pooled PostgreSQL + `npm run db:migrate`; приватный S3 с IAM/CORS.
3. В BotFather зарегистрировать origin/callback, Client ID/Secret, проверить живой login/logout двух аккаунтов.
4. Создать агентский токен и подключить внешний MCP-клиент; проверить Writing и Speaking с аудио.
5. Подключить GitHub/Vercel с раздельными Preview/Production, выполнить checklist в `docs/deployment-vercel.md`. Не объявлять релиз готовым до снятия перечисленных блокеров.

# Подключение облачной версии

Статус: приложение опубликовано на `https://hse-iee.vercel.app`, production migration schema 1 применена, `/api/health` отвечает 200. S3 и Telegram требуют живой проверки; Telegram Client ID/Secret ещё не заданы. Существующих экзаменов 0/30 — это отдельный нерешённый release blocker.

## Архитектура и режимы

Сохранены React + Vite и React Router. `npm run dev` / `npm start` по-прежнему локальные Express + SQLite. `npm run dev:cloud` — тот же frontend с cloud Express API; `api/index.ts` — serverless handler для Vercel, **без импорта SQLite и без записи пользовательских файлов в функцию**. PostgreSQL/Drizzle с pooled Neon connection string; приватный S3-compatible bucket. MCP-сервер `/api/mcp` выдаёт задания внешнему агенту пользователя и принимает проверенный результат; на Vercel нет вызовов OpenAI API.

## 1. Подготовить сервисы и окружения

1. Создать отдельные Neon database/branches для Production и Preview. Выбрать регион рядом с Vercel. Скопировать **pooled** DATABASE_URL с TLS. Не выдавать строку браузеру/агенту. Pool max=3 на экземпляр; отслеживать суммарные connections.
2. Создать приватный AWS S3 bucket (основной проверяемый протокол; альтернативы обязаны поддерживать POST policies и SHA-256 checksum). Включить Block Public Access, шифрование, versioning по необходимости. IAM: только GetObject/PutObject/DeleteObject на этот bucket, checksum HEAD. Никаких public-read ACL.
3. Настроить S3 CORS: точные Production/Preview origins, methods POST/GET/HEAD, разрешить Content-Type/x-amz-*; не добавлять wildcard с credentialed origins. Форматы: browser WebM/M4A; до 20 MB, до 180 сек в интерфейсе. Upload идёт напрямую в bucket по двухминутной POST policy с точными size/MIME/SHA-256. Ссылка чтения — 60 сек после проверки владельца. Обычные постоянные URL не публикуются.
4. Проверку Writing/Speaking выполняет подключённый студентом MCP-клиент с его собственным агентом. OpenAI API key на Vercel не требуется. Для Speaking агенту нужен доступ к аудио; без прослушивания он обязан оставить fluency/pronunciation и общий балл неопределёнными.

## 2. Telegram BotFather

Официальный источник: https://core.telegram.org/bots/telegram-login (прочитан 28.10.2026).

1. Создать/выбрать бота в @BotFather → Login Widget.
2. Зарегистрировать origin `https://YOUR-DOMAIN` и точный callback `https://YOUR-DOMAIN/api/auth/callback` в Allowed URLs. Для локальной проверки зарегистрировать разрешённый loopback URL, если Telegram его принимает; иначе используйте отдельный HTTPS preview.
3. Сохранить **Client ID и Client Secret**, не bot token, в server-only env.
4. Реализация использует официальный `/auth`, `/token`, JWKS и issuer `https://oauth.telegram.org`, scope `openid profile`, S256 PKCE, state + browser binding + nonce, RS256 signature/audience/expiry. UserInfo не вызывается: Telegram его не предоставляет. Nonce строго обязателен — подтвердить его возврат живым тестом.
5. Для preview лучше стабильный staging domain с отдельной БД/ботом. Не подменять APP_URL из Host или произвольного query; она задаётся владельцем.

Сессия opaque в HttpOnly/Secure/SameSite=Lax cookie, только хеш в БД. Срок 7 дней со скользящим обновлением до абсолютных 30. На localhost Secure отключён только для тестирования. Username не уникальный id, привязка — подтверждённый Telegram sub. Изменяющие запросы требуют Origin+CSRF. Отдельная связка Telegram↔другой аккаунт не создаётся.

## 3. Vercel

1. Использовать GitHub repository только для этого каталога. Перед push проверить staged files, исключить data/, matirials/, materials/, .env.
2. Import Project → Vite, root проекта — этот каталог, build `npm run build`, output `dist/web`, Node.js 24. `vercel.json` включает API rewrite, SPA fallback, security headers, maxDuration=240, исключение личных файлов. `.vercelignore` дополнительно исключает пользовательские PDF/БД/тестовые harness.
3. Внести переменные `.env.example` отдельно в Production и Preview. APP_URL — точный HTTPS origin, не path. AUTH_SECRET минимум 32 случайных символа (`openssl rand -base64 48` локально). Для AWS integration использовать `S3_BUCKET_NAME`, `AWS_REGION`, `AWS_ROLE_ARN`; OIDC выдаёт временные credentials. Ни один секрет не должен иметь префикс VITE_. Не добавлять CLI migration/agent tokens в публичные client env.
4. Production-сборка запускает идемпотентную миграцию под advisory lock до публикации новой версии. Для ручного повторного запуска:

```sh
npm ci
# DATABASE_URL задаётся безопасно в окружении этой команды
npm run db:migrate
```

Повторный запуск не применяет schema 1 ещё раз. Functions никогда не запускают DDL. Если миграция не может подключиться к Neon, сборка завершится ошибкой и предыдущая версия останется на домене.
5. Git Integration: назначить production branch, остальные — Preview. В GitHub branch protection требовать verify **и full-content-release-gate**. Последний пока красный: без 30 экзаменов это не приёмка продукта. Для ограниченного staging можно публиковать с честным PARTIALLY COMPLETE; не обозначать staging как готовый production-релиз.
6. В Vercel включить Deployment Checks / branch protection, чтобы публичный production alias не обновлялся до прохождения required checks. Сам факт наличия workflow не настраивает ваш GitHub/Vercel аккаунт автоматически.

## 4. Smoke test живого deployment

- GET `/api/health`: реальная БД и schema=1, без секретов.
- Без сессии `/api/state` возвращает 401; вход Telegram → callback → Dashboard, logout →401.
- Войти двумя реальными тестовыми Telegram-аккаунтами: чужой id попытки/аудио →404, токен агента не даёт доступ к /api/state.
- Сохранить эссе на компьютере, открыть на телефоне. Изменить одновременно: 409 сохраняет конфликтную версию, не затирает текст.
- Записать реальный голос на iPhone Safari и Android Chrome, остановить, загрузить напрямую в приватный bucket. Проверить отказ для чужого пользователя, истечение URL, отказ превышения квоты и удаление.
- Создать агентский токен, подключить MCP, найти pending Writing/Speaking, получить задание и аудио (если есть), отправить JSON-разбор. Fluency/pronunciation не должны получать выдуманные баллы.
- Отозвать токен и убедиться, что MCP отвечает 401. Чужой агентский токен не должен видеть задания другого пользователя.
- Установить PWA вручную. Проверить сеть/офлайн/обновление. На iOS ограничения звонков/lock/background проверять физически; эмуляция viewport этого не заменяет.

## 5. Перенос локального прогресса

В облачных настройках создать migration token (24 часа). Сохранить все локальные браузерные черновики на локальном сайте. В корне проекта:

```sh
npm run migrate:local-to-cloud
# Dry-run не переносит данные. Для apply отдельно задать CLOUD_APP_URL и HSE_MIGRATION_TOKEN.
npm run migrate:local-to-cloud -- --apply
```

CLI проверяет SQLite, делает страховочный бэкап, использует стабильный source UUID и идемпотентные additive batches по попыткам, переносит историю/agent jobs/оценки/reviews и привязанное аудио. Не удаляет SQLite. На несовпадении ранее импортированного источника —409, не перезапись. Отчёт `data/migration-report-*.json`. PDF и непривязанные исторические записи автоматически не переносятся; PDF можно добавить через приватный cloud Materials. Лимит одного импорт-батча 1 MB — очень длинные истории требуют отдельной доработки, не обрезаются молча. Клиентский прогресс после миграции проверить по количеству и открытием нескольких попыток/аудио, затем отозвать migration token.

## 6. Внешние агенты

Cloud settings → agent token на 24 часа. В MCP-клиенте указать URL `https://hse-iee.vercel.app/api/mcp`, транспорт Streamable HTTP, заголовок `Authorization: Bearer <token>`. Попросить агента вызвать `list_pending_assessments`, `get_assessment_job`, при Speaking `get_assessment_audio`, затем `submit_assessment`. Перед этим нажмите «Отправить на ИИ-проверку» на странице секции, проверенного мини-теста или повтора. Для короткого упражнения завершите попытку и нажмите «Подготовить пакет». Задания и ответы считаются данными, а не инструкциями агенту. Не все MCP-клиенты поддерживают пользовательские заголовки; для таких нужен клиент с поддержкой bearer auth.

В терминале можно по-прежнему задать CLOUD_APP_URL, HSE_AGENT_TOKEN и при необходимости AGENT_WORKSPACE. Команды:

```sh
npm run agent:status
npm run agent:sync
npm run agent:export
npm run agent:import -- /absolute/path/report.json
```

Без CLOUD_APP_URL остаётся исходный SQLite workflow. Экспортируются только pending jobs владельца, Markdown/JSON и аудио с проверкой SHA-256. Ни БД credentials, ни чужие данные агенту не выдаются. Отзывать токены в облачных настройках. Никогда не давать cloud-агенту копировать файлы прямо в production SQLite — её в облаке нет.

## 7. Эксплуатация, backup, cleanup и rollback

Neon backups/PITR + S3 versioning/backup настраиваются оператором и не считаются включёнными автоматически. В интерфейсе cloud metadata export без session/agent secrets; аудио отдельно. Полный cloud backup/restore и большие >4.5 MB экспорты ещё не реализованы — не обещать их работоспособность как у локальной JSON-копии.

```sh
npm run cloud:cleanup
npm run cloud:cleanup -- --apply
```

CLI dry-run по умолчанию; apply удаляет только pending objects старше суток и deleting objects, затем устаревшие login/rate/session/token строки. Гонять оператором/в отдельной защищённой CI schedule, не фоновым loop в Functions. Ready-архивы старых записей автоматически не удаляются. Откат frontend/API через Vercel Promote предыдущего deployment; **не откатывать БД удалением данных**. Сначала snapshot/PITR и совместимость schema 1. Не смешивать preview и production БД/bucket prefixes.

Логи: только события/коды, без эссе, аудио, cookies, bearer tokens, OAuth code или API response body. Просматривать Vercel Runtime Logs, Neon connections/slow queries, S3 size/requests. Установить alerts на ошибки.

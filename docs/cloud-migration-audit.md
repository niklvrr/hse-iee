# Аудит и план облачной миграции

Дата: 28 октября 2026. Аудит выполнен **до изменения архитектуры**. Статус исходной версии: PARTIALLY COMPLETE, 7 упражнений, 8 уроков, 14 дней, 9 пользовательских PDF; **0/30 экзаменов**, локального Listening нет. Сохранять несуществующие 30 вариантов невозможно; существующий контент не удаляется и не размножается.

## Исходная архитектура

- React 19/TypeScript/Vite, React Router, Recharts, Lucide; один frontend `apps/web/main.tsx`.
- Express 5: `apps/server/index.ts`, только localhost. `npm run dev` использует Vite middleware; production — static dist/web.
- Синхронный `node:sqlite` в Store: settings, attempts, answer_history, agent_jobs, assessments, import_log, task_state, review_items, material_state. Версия схемы 1. Snapshot задания фиксирован в попытке.
- IndexedDB содержит временные черновики `draft-sub-*`; это единственные браузерные данные без гарантированной серверной копии. Аудио до нажатия сохранения живёт в памяти — риск при закрытии вкладки.
- Файлы агента: submissions/{id}/manifest.json, answer.md, transcript.md, history.json, аудио; agent-jobs pending/results/completed/failed; assessments; progress и review-queue. Сервер импортирует inbox каждые 5 сек.
- API: state/settings, attempts/create/save/finish/audio/export/queue, jobs/export, assessments/import, tasks, reviews, materials, integrity, backups/restore, экспорт JSON/CSV/MD. Авторизации нет, это нельзя публиковать без изменений.
- MediaRecorder выбирает WebM/MP4/Ogg, сервер проверяет контейнер и пишет файл. Оценки произношения по одному транскрипту запрещены.
- Аналитика строится по реальным попыткам; SRS 1/3/7, детерминированная адаптация. Полного Exam Mode нет.
- Исходные проверки: 29 unit/integration/API и 8 E2E Chromium; отдельные тестовые БД. Строгий content gate закономерно красный.

## Ограничения Vercel

SQLite и `data/` не могут служить постоянным многопользовательским хранилищем. Таймеры импорта/бэкапа не выживают serverless lifecycle. Нельзя сохранять сессии/rate limits/AI jobs в памяти. По проверенной документации request/response Functions ограничены 4.5 MB, поэтому облачные аудио загружаются напрямую в S3 по короткоживущей подписанной операции. Конфигурация Functions не должна включать пользовательские PDF/БД в bundle.

## Решение

**Вариант A: оставить Vite и React Router.** Перенос в Next.js не нужен: уже есть работающие страницы и API-контракт. Добавить отдельный cloud Express handler для Vercel Functions, PostgreSQL через Drizzle/node-postgres с pooled Neon URL, приватный S3-compatible bucket. В облачном графе импортов не должно быть node:sqlite или локальных пользовательских файлов. Локальный сервер/SQLite/CLI сохраняются. Общие контент, рубрики и алгоритмы переиспользуются, аккаунт облака один — Telegram.

Сессии/PKCE-state/agent tokens/AI job lifecycle/rate limits — PostgreSQL. Все приватные операции строго user-scoped, составные owner FK, optimistic revision и история конфликта. Cloud API сохраняет совместимую форму state/attempt, не создаёт второй frontend или отдельную систему прогресса.

## Порядок реализации

1. Выделить чистые контент/крипто/рубрики без доступа к локальной БД.
2. SQL migration и Drizzle schema, owner-scoped repository, тестовая PostgreSQL.
3. Официальный Telegram OIDC code+S256/state/nonce/JWKS, opaque HttpOnly sessions и CSRF.
4. Приватные S3 upload/read/delete, metadata/квоты, без выдачи приватного bucket публично.
5. Vercel API handler, локальный cloud development entry, одинаковый frontend API.
6. OpenAI provider с structured JSON, отдельная транскрипция без фиктивной оценки произношения, persist-before-call, дедупликация/лимиты/неопределённый outcome без автоматической повторной оплаты.
7. Аутентифицированные агентные export/import/CLI; идемпотентная additive миграция локального профиля с бэкапом, без удаления SQLite.
8. PWA app-shell без приватных API в CacheStorage; пользовательские IndexedDB outbox/drafts, конфликтные версии и явная синхронизация; мобильные улучшения.
9. Тесты, CI, документация сервисов/стоимости/отката, честная матрица готовности.

## Перенос и предотвращение потери данных

Локальная БД остаётся канонической для локального режима. Перед переносом — проверка и страховочный бэкап, dry-run по умолчанию; явный scoped migration token выбирает владельца. Стабильные import IDs/хеши предотвращают дубли. Existing cloud records никогда не перезаписываются локальным импортом молча; конфликт останавливает/сохраняет обе версии. Аудио загружается до фиксации ссылки, orphan objects отслеживаются metadata. После миграции — counts/checksums и отчёт. Несохранённые IndexedDB-черновики сначала сохранить локально; серверный CLI не может читать их из браузера.

## Риски и реальные внешние блокеры

Нужны аккаунты/credentials Vercel, Neon, S3, Telegram Client ID/Secret, OpenAI API. Их наличие и успешный production deploy не предполагаются. Git root выше проекта, в домашнем каталоге: не commit/push без явного запроса; GitHub/Vercel linking документируется, а не выполняется тайно.

Telegram https://core.telegram.org/bots/telegram-login прочитан: официальный OIDC discovery, auth/token/JWKS, Basic token exchange, PKCE S256, scopes openid profile; userinfo нет. Callback и origin зарегистрировать в BotFather.

Обе предложенные OpenAI Help ссылки вернули 403. Доступная публичная регистрация независимого приложения для расходования ChatGPT plan **не подтверждена**, scopes/endpoints не придуманы. Реализуется API-альтернатива с отдельной оплатой; ChatGPT-кнопка подключения не показывается как действующая.

https://platform.openai.com/docs/guides/speech-to-text прочитана: рекомендуется gpt-transcribe, webm/m4a поддержаны, файл до 25 MB; Ogg не перечислен. Транскрипция не означает оценку произношения. Модель текстовой оценки — явная серверная конфигурация с проверкой реальным аккаунтом перед релизом.

## Приёмка

Миграция не исправляет отсутствие полного экзаменационного контента. Mock/локальные интеграционные тесты не заменяют реальный Telegram/OpenAI/S3/Neon/deploy. Без credentials статус интеграций — implemented/unverified, общий статус PARTIALLY COMPLETE.

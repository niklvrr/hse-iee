# HSE English Prep

Локальное приложение подготовки к НЭ ВШЭ. **PARTIALLY COMPLETE**: работающее приложение с сохранением ответов и независимой проверкой, но **не готовая платформа из 30 экзаменов**.

## Cloud Edition — продолжение того же проекта

Добавлены Vercel API, PostgreSQL/Drizzle (Neon), приватный S3, Telegram OIDC+PKCE, OpenAI API provider с контролем повторной оплаты, owner-scoped cloud agent workflow, миграция SQLite, offline outbox и PWA. **Живой deployment и сервисы не подключены**: нужны ваши credentials и финальные smoke checks. Sign in with ChatGPT plan не подтверждён и не изображается действующей интеграцией. Подробная матрица — [CLOUD_IMPLEMENTATION_STATUS.md](CLOUD_IMPLEMENTATION_STATUS.md).

Локальный режим/контент не удалены. Для облачного режима:

```sh
npm install
# Скопировать .env.example в .env и заполнить серверные настройки
npm run db:migrate
npm run dev:cloud
```

APP_URL по умолчанию в примере: http://127.0.0.1:4311. Нужны PostgreSQL и официальный Telegram client; development не содержит обходного входа. Для Vercel — `vercel.json` и [пошаговая настройка](docs/deployment-vercel.md). Основные команды:

```sh
npm run migrate:local-to-cloud             # dry-run
npm run migrate:local-to-cloud -- --apply  # бэкап + перенос в явно выбранный аккаунт
npm run agent:sync                        # cloud: CLOUD_APP_URL + HSE_AGENT_TOKEN
npm run typecheck
npm run lint
npm test                                 # cloud PG tests требуют DATABASE_TEST_URL
npm run test:cloud:e2e                    # изолированная PostgreSQL обязательна
```

Схема: Vite SPA → Vercel Function → PostgreSQL/S3; никаких постоянных файлов/таймеров внутри Function. Прогресс единый для Telegram-аккаунта. Резервная локальная база не удаляется миграцией. Новый CLI выбирает cloud только при наличии CLOUD_APP_URL, иначе сохраняет прежнее поведение.

Новые зависимости: `drizzle-orm`, `pg`, `jose`, `openai`, AWS S3 SDK/presigned POST/request-presigner, `dotenv`; dev — ESLint/typescript-eslint/esbuild и типы pg. Цена и лимиты: [docs/cost-estimate.md](docs/cost-estimate.md). Офлайн/мобильные ограничения: [docs/cloud-sync.md](docs/cloud-sync.md). Аудит до миграции: [docs/cloud-migration-audit.md](docs/cloud-migration-audit.md).

Проект: `/Users/romanikolaev/HSE/IEE`.

## Запуск

Требуется Node.js >=24 (используется встроенный SQLite), npm. Проверено на Node 26.11.1 / macOS.

```sh
npm install
npm run dev
```

Открыть **http://127.0.0.1:4310**. Один локальный сервер обслуживает frontend и API. Нет Docker, обязательного API-ключа, внешних шрифтов или автозапуска ИИ.

Production (Node/tsx остаются необходимы):

```sh
npm run build
npm start
```

Переменные запуска: `PORT=4310`, `HSE_DATA_DIR=/absolute/path` (по умолчанию `data/`). Не запускайте два сервера с одним каталогом. Не используйте `npm install --omit=dev`: сервер запускается через tsx. Не публикуйте сервер в интернете.

## Реализовано

- Dashboard без фиктивных результатов, темы и мобильная навигация.
- 14-дневный чек-лист с четырьмя навыками ежедневно и переносом блоков.
- 3 оригинальных коротких Reading-упражнения (14 вопросов), 2 Writing-задания с образцами и реальным графиком, 2 Speaking-задания с записью.
- 8 уроков с мини-тестами; адаптивная рекомендация сложности; повторение ошибок 1/3/7 дней.
- SQLite, версионированные черновики, неизменяемые завершённые попытки, файловые JSON/Markdown-проекции, IndexedDB-кэш, серверные дедлайны.
- Запись и воспроизведение микрофона, ручной/импортированный транскрипт. Транскрипция моделью не встроена.
- Очередь проверок, экспорт промпта ChatGPT и JSON, импорт оценок через сайт/CLI/файловый inbox, версии оценок и журнал.
- JSON-бэкап с аудио и SHA-256, проверка и восстановление с предварительной страховочной копией; CSV и Markdown-экспорт.
- Каталог 9 пользовательских PDF из `matirials/`, добавление PDF в `materials/`, поиск, теги, избранное и изученное. Содержимое исходных PDF не анализировалось.

## Критические ограничения

**Учебных полных вариантов: 25/30. Разных Listening-секций: 15/15; потоковых записей: 45/45. Локально поставляемых записей: 0.** Exam Mode доступен для первых двадцати пяти вариантов. По уточнённому объёму каждая из 15 разных Listening-секций будет использована в двух полных вариантах; Reading, Writing и Speaking должны быть разными во всех 30. Аудио VOA требует интернета. Нет полной офлайн-подготовки по всем навыкам, всех вариантов, полноценной статистической модели оценки, ZIP, автоматической транскрипции и автоматического изменения плана агентом. Подробности: [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Проверки

```sh
npm run build
npm test
npx playwright install chromium
npm run test:e2e
npm run agent:validate
npm run content:validate -- --practice-only
npm run content:validate
```

Последняя команда **ожидаемо завершается с ошибкой**: строгие требования полного контента не выполнены. Это не повод обходить проверку. `--practice-only` проверяет только текущие упражнения. Playwright использует изолированную базу под `data/e2e-*`, не личную базу. Синтетические E2E-оценки никогда не загружаются в пользовательскую базу.

## Проверка отдельным Codex

1. Завершите Writing/Speaking на сайте, нажмите «Подготовить для проверки в ChatGPT» или создайте пакет в «Проверки ИИ».
2. В корне проекта:

```sh
npm run agent:status
npm run agent:export
codex exec --sandbox workspace-write "Read agents/AGENTS.md and review pending jobs. Write JSON results only into data/agent-jobs/results using atomic rename."
```

Проверено наличие **codex-cli 0.160.0**, синтаксис `exec --sandbox workspace-write` подтверждён локальным `--help`. Сам агент в ходе разработки не запускался; нужна ваша настроенная авторизация, доступная модель и лимиты. Никакого гарантированного аудиоанализа Codex нет.

Работающий сервер импортирует JSON из inbox каждые 5 секунд. Либо:

```sh
npm run agent:import -- /absolute/path/report.json
npm run agent:validate
```

Сайт обновляет очередь каждые 15 секунд; откройте результат попытки, чтобы увидеть оценку. Для ChatGPT скопируйте/скачайте промпт, отдельно приложите аудио, если оно требуется, и вставьте полученный JSON в «Проверки ИИ». Без настоящего анализа аудио произношение и беглость должны оставаться `not_assessed`.

## Документация

[Исследование НЭ](docs/hse-exam-research.md) · [Архитектура](docs/architecture.md) · [Данные](docs/storage.md) · [Агенты](docs/agent-workflow.md) · [Оценивание](docs/assessment.md) · [Источники](docs/content-provenance.md) · [Тестирование](docs/testing.md) · [Руководство](docs/user-guide.md).

Личные результаты и аудио находятся в `data/`; не отправляйте их в Git. Бэкап прогресса не включает пользовательские PDF — сохраняйте `materials/` и `matirials/` отдельно. Приложение не связано с НИУ ВШЭ, не выставляет официальные оценки и не гарантирует результат за 14 дней.

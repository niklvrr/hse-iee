# Проверка качества

## Cloud Edition

Добавлены `tests/cloud.test.ts` и `tests/cloud-e2e/`. JWT signature/issuer/audience/expiry/nonce проверяются с локальным JWKS. При DATABASE_TEST_URL cloud integration создают случайную отдельную PostgreSQL schema, применяют настоящую миграцию, тестируют ownership/CSRF/logout, conflict history, idempotency/AI reservation/concurrency/failure, S3 metadata/удаление и локальный импорт. Без DATABASE_TEST_URL PostgreSQL-сценарии **пропускаются**, поэтому обычный `npm test` без env не считать проверкой облачной БД.

```sh
DATABASE_TEST_URL=<isolated-test-db> npm test
DATABASE_TEST_URL=<isolated-test-db> npm run test:cloud:e2e
```

Cloud E2E запускает только `tests/helpers/cloud-server.ts`: искусственный вход/провайдер/хранилище, настоящий PostgreSQL и production frontend/service worker. Этот harness не входит в Vercel dependency graph и исключён из публикации. Проверяются Writing+mock AI, offline/reconnect/cache separation, Speaking direct upload c test microphone, manifest/public theory offline/private cache exclusion, 390/412px+rotation. Это **не** живые Telegram/OpenAI/S3 и не настоящие iOS/Android. Подробный актуальный статус — CLOUD_IMPLEMENTATION_STATUS.md.

`npm run build` теперь также компилирует serverless handler и проверяет отсутствие локального SQLite Store в графе импортов. Это не подтверждение Vercel runtime или deploy.

Среда: macOS arm64, Node 26.11.1, npm 11.20.0. Проверки выполнялись 28 октября 2026.

## Команды

```sh
npm run build
npm test
npx playwright install chromium
npm run test:e2e
npm run content:validate -- --practice-only
npm run content:validate
npm audit
npm run agent:validate
```

Текущие числа и итог последнего прогона — в IMPLEMENTATION_STATUS.md. `npm run build` включает строгую проверку TypeScript и Vite production bundle. `npm test` — чистые алгоритмы, SQLite, API, импорт и backup. Автоматическая проверка полного контента ожидаемо падает, ограниченная проверка 7 упражнений проходит. Это **не полная приёмка**.

## Что покрывается

Unit/integration: нормализация ключей и орфография; отсутствие фиктивных Writing-баллов; границы плана; 1/3/7 дней и сброс серии; все навыки в адаптации; четыре навыка ежедневно; валидность контента; отказ полного content gate; SQLite-перезапуск; revision-конфликт/история/immutability; скрытие ключей; серверный deadline; восстановление проекций; повторный/версионированный импорт; mismatch/hash/критерии; запрет оценки произношения по транскрипту; невалидное аудио; backup/restore, traversal и подмена полей; целостность аудио; Host/Origin/client header и HTTP-сохранение.

Playwright: профиль/план/PDF; Reading save/reload/grade; Writing autosave/reload, скачивание ChatGPT-промпта и импорт синтетической оценки; Speaking с настоящим MediaRecorder и подставным устройством Chromium; ссылки на внешние аудиозадания Listening и честная недоступность полного Exam Mode; скачивание и восстановление JSON-бэкапа; темы; мобильная навигация и отсутствие horizontal overflow; все маршруты без runtime exceptions; закрытые private dev paths.

Тестовая БД находится в уникальном `data/e2e-*`; реальные данные в `data/database.sqlite` не используются. Unit/API используют отдельные временные каталоги и удаляют **только собственный тестовый каталог**. Синтетическая оценка и аудио используются исключительно в изолированных тестах. Никакого мокового экзамена в production-контенте нет.

## Визуальный контроль

Playwright снимает `test-results/dashboard-desktop.png`, `dashboard-dark.png`, `plan-mobile.png`. Светлая/тёмная desktop и mobile проверены просмотром снимков. Это не полноценная accessibility-аудитория и не покрытие всех браузеров.

## Не проверено / недоступно

- Реальный физический микрофон и качество реального голоса вручную не проверялись. Тестовый медиапоток не заменяет эту проверку.
- Полный экзамен и реальный Listening не протестированы: их контент и режим не реализованы. Тест утверждает честную блокировку, а не прохождение экзамена.
- Самостоятельная реальная проверка Codex/ChatGPT не запускалась; проверен локальный протокол с тестовой оценкой, а не качество ИИ.
- ffprobe отсутствует в PATH. Декодирование учебных аудио не проверялось, поскольку их нет. Проверка заголовка при записи — не полный аудиодекодер.
- Нет независимой экспертной редакторской оценки всех материалов и исчерпывающего тестирования аварий питания/диска.
- React Testing Library отдельно не подключена; браузерные проверки UI выполнены Playwright.

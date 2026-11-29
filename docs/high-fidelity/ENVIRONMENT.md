# Окружение и исходный ARTYX

Снимок Bootstrap · 2026-11-29 · Linux · baseline `594951c8d8dee79f9c597cb73e3f951c86d2079e` с локальной `release/pages`. На старте tracked/index и untracked рабочие изменения отсутствовали. Игнорируемые роли, references и review присутствовали. Ветка `feat/high-fidelity` до Bootstrap отсутствовала.

## Codex

- CLI `0.172.0`. GUI/Work имеет отдельный runtime и свои управляемые права. Первоначально .git и .agents были read-only, владелец разрешил локальные записи для Bootstrap. Проект не объявляет sandbox, approval policy, разрешения сети или trust.
- App Server `model/list` вернул `gpt-6.2-sol` и `gpt-6.1-sol` с `low, medium, high, xhigh, max, ultra`, `gpt-6-luna` с `low, medium, high, xhigh, max`. Это проверка каталога выбранного провайдера. Роутинг в [ORCHESTRATION](ORCHESTRATION.md). Достоверные остатки лимитов при аудите не наблюдались.
- `app-server --strict-config --print-startup-config` и `config/read` подтвердили загрузку project layer, Sol/high, V1, лимиты 2 и 1. `codex debug prompt-input` показывает все 12 имён hf-ролей вместе с закреплёнными моделями в описании инструментов. `skills/list` вернул 14 включённых repo Skills, без ошибок проекта.
- `goals` и `hooks` включены в `codex features list`, в сгенерированном протоколе есть `thread/goal/*`. Основной Goal подготовлен в [GOAL](GOAL.md). Его исполнение начинается отдельным запросом. Проектный SessionStart обнаружен через `hooks/list` и требует локального доверия. Глобальные Spaffy hooks проверяют Git origin и исключают ARTYX. Проект поддерживает MCP, глобально обнаружены Figma и Playwright.
- В версии 0.172.0 `agents.max_depth` действует на V1. В V2 и Work соблюдение глубины зависит от хоста и поручения. Выполнение каждого профиля и наблюдение срабатывания ограничений остаются проверками реальной сессии. [Версионная схема Codex](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/config.schema.json), [Subagents](https://developers.openai.com/codex/subagents/), [Skills](https://developers.openai.com/codex/skills/), [App Server](https://learn.chatgpt.com/docs/app-server), [Commands](https://developers.openai.com/codex/cli/slash-commands/).

## Каталог моделей провайдера

| ID | Доступные reasoning levels |
|---|---|
| gpt-6.2-sol, gpt-6.2-astra, gpt-6.1-terra, gpt-6.1-sol, gpt-6-astra, gpt-6-sol, gpt-5.6-sol, gpt-5.6-terra | low, medium, high, xhigh, max, ultra |
| gpt-6-luna, gpt-5.6-luna | low, medium, high, xhigh, max |

## Инструменты

| Компонент | Обнаружено |
|---|---|
| Node, npm, Python, Git | 22.21.1, 10.9.4, 3.14.8, 2.56.0 |
| Приложение по package.json, lock и npm ls | Next 16.4.6, React/React DOM 19.3.1, Three 0.187.0, R3F 9.8.2 |
| Проверки | TypeScript 5.9.3, oxlint 1.95.0, @playwright/test 1.60.0 |
| Браузеры | Chromium 158.0.8127.88, в Playwright cache есть Chromium, Firefox и WebKit. Прогон Bootstrap использовал системный Chromium. Safari и реальный мобильный браузер требуют отдельной проверки |
| CLI медиа | FFmpeg 9.0.2, ImageMagick 7.1.2-34, rg и jq 1.8.2 |
| GPU/CPU профилирование | Chromium DevTools, существующий measure.mjs, glslangValidator 16.6.0, устройства /dev/dri. perf отсутствует. Сравнимые измерения и тип реального backend определяет HF-00 |
| Blender | CLI отсутствует, генераторы и прежний экспорт доступны. Headless проверка отложена до HF-02 |
| glTF | glTF Transform CLI 4.5.0 добавлен в пользовательский npm cache, package.json и lockfile прежние |
| Rust и Cargo | 1.91.1 и 1.91.1. WASM-target, bundler и преимущества обмена проверяются в HF-10 |

`npm ls --depth=0` показал две extraneous зависимости установленного дерева для WASM-варианта sharp. Версии заявленных зависимостей берутся из lockfile, чистое воспроизведение — `npm ci`. Существующие CI uses checkout@v6, setup-node@v4/Node 22, `npm ci`, check и Pages build. Деплой настроен для main и ручного запуска.

## Аудит входного кода

| Система | Путь и подтверждение |
|---|---|
| Лоадер и GPU lifecycle | `Experience.tsx`, `scene/Surface.tsx`, `Ocean.tsx`, `scene/warmup.ts`: живой стык с видео буя, preload, compileAsync, warm draws и WebGL2 fence. Точные задержки и совместимость измеряются в HF-00 |
| Маршрут | `model/route.ts`, `scene/camera/route.ts`, `model/ascent.ts`, `Experience.tsx`: прокрутка, 49/115 м, точки возврата и отдельный прогон двух всплытий в release.spec |
| Вода и среда | `scene/water/`, `scene/environment/` и текущие GLB. Существуют слои воды, лёд, дрейф, shelf, рельеф разлома и бентос. Часть параметров меняется для balanced |
| Фауна | `scene/creatures/Creatures.tsx`, `whale-route.ts`, `school.ts`, `jelly.ts`: замкнутая траектория, процедурная анимация, инстансы стаи, реагирующая симуляция. Отдельные Blender-экспорты фауны являются рабочими материалами |
| Судно и терминал | `scene/wreck/`, `public/models/wreck-*.glb`, проекция CRT и одна конфигурация контактов |
| Аудио и fallback | `audio/Mix.ts`, `Experience.tsx`, `src/app/work/page.tsx`: Web Audio по жесту, переключение звука, постеры и HTML-путь с доступными контактами |
| Запуски и доказательства | `scripts/browser.mjs`, `capture.mjs`, `voyage.mjs`, `measure.mjs`, Playwright route/release и чистые node tests |
| Локальная история | START, AUTOPILOT, P00–P08, ROLES и review/STATUS описывают исходный цикл. Текущие reference PNG и review сохранены на машине, Git их не переносит. Реестр поставляемых ресурсов — art/ASSET_REGISTER.md |
| Удалённые ссылки | Публичный репозиторий прочитан, GitHub Pages вернул HTTP 200 при локальном curl. Функциональный браузерный прогон выполнен на локальной сборке. Remote Git и production не менялись |

Ссылки в таблице сокращают префикс `src/widgets/ocean-experience/`. GLB в public шесть: буй, лёд, дно, разлом, корабль снаружи и внутри. Прошли glTF validation без ошибок, пять имеют предупреждение о runtime-generated tangent space. Это наблюдение о переносимости normal mapping, исправление относится к задачам обработки соответствующих ассетов. [Публичный репозиторий](https://github.com/Artyx71/ARTYX).

В baseline подтверждены глубиномер, индикатор состояния, профиль всплытия и аудиослой pulse. Отдельный компонент или управление сонаром в текущем src и SPEC не обнаружены. Для HF-00 предусмотрена сверка формулировки «существующий сонар» с этими элементами и референсами до постановки отдельной задачи.

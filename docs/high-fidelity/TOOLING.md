# Инструменты и явные проверки

## Доступные команды

| Назначение | Команда |
|---|---|
| Состояние и возобновление | `python3 scripts/high-fidelity/state.py status` из корня |
| Проверка журнала и графа | `python3 scripts/high-fidelity/state.py validate` |
| Инженерный gate | `bash scripts/high-fidelity/gate.sh` последовательно запускает check, build и Playwright |
| Проверка перед коммитом | `python3 scripts/high-fidelity/scope.py --task HF-xx-nnn`, для журналов `--journal`. Сверь также сам staged diff и наличие секретов |
| Инвентарь и валидация GLB | `bash scripts/high-fidelity/asset.sh public/models/amber-buoy.glb`, необязательный второй аргумент — лимит байтов |
| Playwright Test | `npm run test:e2e -- --list`, `npm run test:e2e -- tests/release.spec.ts` после build |
| Локальное приложение для диагностики | `npm run start -- -p 4173` после build |
| Камера и кадры | `ARTYX_CAPTURE_STRICT=1 ARTYX_CAPTURE_DIR=review/HF-00/frames ARTYX_CAPTURE_MODE=desktop ARTYX_CHAPTERS=surface,terminal,rift node scripts/capture.mjs` |
| Непрерывный прогон A/V | `ARTYX_RECORD_DIR=review/HF-00/voyage ARTYX_BUILD_ID=<build-id> node scripts/voyage.mjs` |
| Измерения | `ARTYX_MEASURE_FILE=review/HF-00/measurements.json node scripts/measure.mjs` |
| Контактный лист | `magick montage review/HF-00/frames/desktop/*.jpg -thumbnail 320x180 -tile 3x -geometry +5+5 review/HF-00/contact-sheet.jpg` |

Для фазового gate освободи порт 4173 перед запуском, чтобы Playwright поднял сервер на свежей сборке. Перед захватом создай каталог фазы, запиши SHA и `.next/BUILD_ID`. Подставь фактический build ID без угловых скобок. `ARTYX_CAPTURE_MODE=portrait` устанавливает 390×844, `static` проверяет reduced motion. Strict capture проверяет ошибки страницы, console.error, HTTP 4xx/5xx и сетевые сбои. Отменённые браузером запросы проверяй отдельно по сценарию. Текущий capture ждёт реальные позы, но движущаяся симуляция зависит от времени. В HF-00 добавить воспроизводимый seed/time probe при необходимости, затем сохранить и естественный проход. Флаг `--posters` экспортирует в public и используется только по отдельному поручению на обновление постеров. Для прогона браузера с ошибками, сетью, viewport и DOM используй существующие тесты и Playwright API. Формальная проверка остаётся в Playwright Test.

На машине `playwright-cli` показывает версию 1.60.0 и справку стандартного CLI Playwright. Отдельный session-oriented `@playwright/cli` с `open/snapshot` самостоятельно не устанавливался. Встроенный Playwright CLI покрывает screenshot, codegen и traces, проектные скрипты — сценарии, которые требуют устойчивой позы или измерений. [Playwright Test CLI](https://playwright.dev/docs/test-cli), [Playwright CLI для агентов](https://playwright.dev/docs/getting-started-cli).

## Проверка ассетов и шейдеров

Прогреть локальный npm cache можно командой `npm exec --yes --package=@gltf-transform/cli@4.5.0 -- gltf-transform --version`. Этап Bootstrap выполнил её и подтвердил версию. Ворота используют cache в offline режиме. Для нового окружения сделай прогрев после проверки источника. Отдельные inspect/validate, dedup/prune, meshopt, ktx2/basisu или draco доступны через [CLI](https://gltf-transform.dev/cli). Для KTX2 нужен подходящий KTX-Software encoder. Подсчёт геометрии, материалы и текстуры даёт inspect, корректность формата — validate. Ошибки блокируют использование. Предупреждения нужно просмотреть и сопоставить с baseline. Bounds, attachment, анимации, лицензия и размер проверяются по карточке [ASSET_PIPELINE](ASSET_PIPELINE.md). Точные семантические проверки нового ассета оформляются в его поручении.

Запускай реальную production-сборку и E2E с контролем ошибок WebGL на путях загрузчика, ватерлинии, рубки и разлома. `glslangValidator` пригоден для извлечённых полных шейдеров с include и define, используемыми Three.js. Подстановка версий и наборов uniforms зависит от runtime. HF-07 добавляет покрытие вариантов, для которых появятся новые шейдеры.

Blender и perf в PATH отсутствуют. Для HF-02 использовать официальный [Blender](https://www.blender.org/download/) portable в пользовательском каталоге, зафиксировать версию и SHA-256. Для CPU уже доступен браузерный профайлер. Системный perf опционален после проверки разрешений. Rust/Cargo доступны, целевые WASM инструменты проверяются в HF-10 по измеренному кандидату.

## Hooks

Проектный `SessionStart` вызывает read-only status для startup/resume, timeout 5 секунд. Для включения Codex предлагает просмотреть источник и доверить определение через `/hooks`. До этого команда status в GOAL выполняет ту же проверку явно. Изменение ассета и шейдера, завершение задания/фазы и staged gate привязаны к точным поручениям. Их запускает ведущий. Состояние записывается заранее и между значимыми переходами. Автоматическое завершение сессии не гарантирует запись при аварийном выходе. Доверие к проектному hook и его live delivery проверяются при отдельном запуске. [Нативные события и trust](https://developers.openai.com/codex/hooks/).

## MCP и плагины

Проект не объявляет серверов. В окружении обнаружены пользовательские Figma и Playwright, параметры и доверие проекта их не меняют. Playwright MCP использовать только для необходимого интерактивного сценария, который не покрывают штатные скрипты. Blender MCP отложен до конкретной интерактивной потребности. Массовая работа — headless Python. Context7 отложен, официальных страниц достаточно. Asset Search/Sozai не требуется до поиска конкретного лицензируемого ассета. GitHub MCP не используется для локальных Git-операций. Filesystem, Memory, Sequential Thinking, вторые браузерные интеграции, отдельные frameworks и telemetry не требуются.

Для нового стороннего сервера сначала проверь официальный источник, актуальную версию, лицензию, сетевые и файловые полномочия, код запуска и воспроизводимую установку. Предпочитай минимум прав, проверенные источники и локальные зафиксированные зависимости.

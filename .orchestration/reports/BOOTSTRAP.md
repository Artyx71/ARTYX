# ARTYX · Bootstrap report

## Environment

Codex CLI 0.172.0, штатные проектные config, custom agents, repo Skills, App Server, MCP, hooks и Goal. Провайдер подтвердил GPT-6.2 Sol и GPT-6.1 Sol с low/medium/high/xhigh/max/ultra, GPT-6 Luna с low/medium/high/xhigh/max. Стек, версии, GPU-инструменты, аудит исходников и ограничения описаны в [ENVIRONMENT](../../docs/high-fidelity/ENVIRONMENT.md).

## Configuration

Проектный профиль GPT-6.2 Sol/high, V1 agents, максимум два дочерних потока, глубина один уровень. В CLI это технические параметры схемы 0.172.0. Выборочное делегирование, границы путей, read-only аудит и запрет рекурсии дополнительно описаны в инструкциях. Настройки sandbox и approvals наследуются. Codex Work может применять профиль хоста.

## Agents

12 ролей обнаружены в нативном `additional_tools`. GPT-6.2 Sol/high — art director, graphics, performance, WASM, reviewer. GPT-6.1 Sol/medium — asset, simulation, cinematic, audio. GPT-6 Luna/low — explorer. GPT-6 Luna/medium — frontend и QA. Общий вход и выход заданы в [ORCHESTRATION](../../docs/high-fidelity/ORCHESTRATION.md). Smoke-сессия сообщила ответ hf-explorer. Обнаружение профилей подтверждено метаданными инструмента, навык остальных ролей проверяется при первом поручении.

## Skills

14 проектных Skills доступны как repo scope и прошли skill-creator quick validation. Они покрывают оркестрацию, контекст, Blender, фауну, среду, шейдеры, оптимизацию, кинематографию, звук, визуальный контроль, производительность, регрессии, релиз и WASM. Выбор задан в TASKS.

## Tooling

Сохранены штатные npm, Playwright, capture/voyage/measure и генераторы. glTF Transform CLI 4.5.0 прогрет в npm cache и проверен на шести GLB. Добавлены инженерный gate, валидация ассета, staged scope и атомарный журнал. Новые MCP и глобальные зависимости не добавлялись. Доступ и обоснование альтернатив в [TOOLING](../../docs/high-fidelity/TOOLING.md).

## Orchestration

[ROADMAP](../../docs/high-fidelity/ROADMAP.md) содержит HF-00–HF-13 и 19 стартовых поручений с ацикличными зависимостями. Состояние, решения, блокеры, бюджет и [стартовый checkpoint](../checkpoints/bootstrap.json) отслеживает ведущий. Политика задаёт максимум три корректировки после первичной реализации. Принятие фазы требует кандидата, детерминированного gate, доказательств и независимого reviewer. Медиадоказательства остаются в review. Проектный SessionStart обнаружен, но имеет статус untrusted. Ручной статус из GOAL работает до доверия к hook.

## Git

Ветка `feat/high-fidelity` создана от `594951c8d8dee79f9c597cb73e3f951c86d2079e`. SHA инфраструктуры выдаёт `git log -1 --format=%H -- .orchestration/checkpoints/bootstrap.json`. Bootstrap checkpoint записан до коммита и содержит входной HEAD. Существующие локальные роли, P00–P08, приложение, зависимости, тесты, ассеты и Pages workflow сохранены. Добавлена диагностика к локальному capture. Никаких remote записей.

## Verification

- `bash scripts/high-fidelity/gate.sh` прошёл полностью. `npm run check` — TypeScript, oxlint, 11 тестов чистой логики.
- `npm run build` — локальная production сборка.
- `npm run test:e2e` — 14 тестов в системном Chromium, включая offline desktop/portrait, обе точки всплытия, повторный вход, контекст, доступ к проектам и контактам.
- Strict capture успешно проверил поверхность, терминал и разлом на desktop и терминал в портрете. Кадры просмотрены. Материалы — `review/HF-bootstrap/contact-sheet.jpg` и `review/HF-bootstrap/frames/portrait/s8.jpg`.
- Шесть GLB прошли glTF validate без ошибок, пять имеют предупреждение о tangent space. Проверены отказ на повреждённом GLB и лимите байтов.
- Config и hooks разобраны в установленных CLI/App Server, 12 ролей и 14 Skills найдены. JSON и DAG прошли проверку, цикл, дубликат, нарушенный путь и ложная приёмка отвергнуты. Невалидная атомарная запись сохранила оригинал. Staged gate отклонил изменение src/app/page.tsx в изолированном индексе.
- Полный HDR/GLSL/Blender пайплайн, аппаратный GPU timing, пороги регрессии, реальный телефон/Safari и полная визуальная baseline — задачи HF. Отдельный запуск основного Goal и live execution доверенного hook не выполнялись.

## Blockers

В текущем Bootstrap препятствий для запуска HF-00 нет. Blender понадобится для HF-02, целевые устройства — для полной матрицы. [BLOCKERS](../BLOCKERS.md) фиксирует предпосылки и варианты продолжения.

## Next command

В чистом рабочем дереве ветки `feat/high-fidelity` запустить `codex --strict-config -m gpt-6.2-sol -c 'model_reasoning_effort="high"'` и ввести команду /goal из [GOAL.md](../../docs/high-fidelity/GOAL.md). Для восстановления выбрать прежнюю сессию через `codex resume` или открыть новую в той же ветке и загрузить checkpoint по GOAL. Первая готовая задача — HF-00-001.

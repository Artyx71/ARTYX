# HF-02-001 · ассет · попытка 1/4

Вход: `a26b26d1c8fff9352c40612c2cba038bef00021c`, принят HF-01 `a2c90179e70ed288cd7de213e3c410b667d848bf`. Результат asset-проверок: PASS; фазовую и браузерную приёмку выполняет ведущий отдельно.

## Файлы и происхождение

- `art/pipeline/build_pilot.py` — канонический регенерируемый источник high-poly, ретопологий, UV и bake.
- `art/pipeline/run_pilot.py` — два headless запуска, SHA-повтор, offline CLI inspect/validate, Meshopt и декодированная семантика.
- `art/pipeline/verify_pilot.mjs` — проверка 6 GLB после декодирования; иерархия, origin/transforms, карты, UV/tangent, bounds, attachment, пустой список анимаций/morph.
- `art/pipeline/LICENSE.md` — оригинальный материал ARTYX для локального использования в проекте; общая открытая лицензия владельцем не назначена, сторонних входов нет.
- `docs/high-fidelity/ASSET_PIPELINE.md`, `ASSET_BUDGETS.md` — воспроизведение, контракты, результаты, ограничения.
- `review/HF-02/staging/pilot-lod{0,1,2}.glb` и `pilot-lod{0,1,2}-meshopt.glb` — точные staging-файлы для браузерной приёмки. `pilot-high.blend` — редактируемый high-poly с материалом; девять PNG — запечённые карты. Бинарные рабочие материалы в Git не добавлялись.

## Контракт и результат

Оригинальная металлическая панель с четырьмя болтами; high-poly 157680 треугольников. Идентификатор генерации `seed=2049`; случайных выборок нет, встроенный шум Blender задан фиксированными параметрами. Blender 4.5.3 LTS, официальный архив SHA-256 `975c58fcb244273838534bba771e64ad87739216b0f9b39a888531a49a72d845`; CLI `@gltf-transform/cli@4.5.0` offline.

| LOD | Треугольники | Вершины сетки | Upload vertices | Plain, байт | Meshopt, байт |
|---|---:|---:|---:|---:|---:|
| 0 | 2844 | 1432 | 1848 | 242160 | 160200 |
| 1 | 860 | 440 | 674 | 185108 | 157708 |
| 2 | 412 | 216 | 464 | 181192 | 163720 |

Одна UV, один mesh/primitive/material на LOD, 3×256² PNG. Раздельная UV и selected-to-active DIFFUSE color/NORMAL tangent/ROUGHNESS для каждого LOD. Все 9 карт имеют вариативность, `map-stats.json`. Tangent экспортируется после явной триангуляции; первоначальное диагностическое сообщение Blender устранено, финальные build-логи его не содержат.

Root `HF02_Panel` identity, origin в центре плиты, дочерние `Panel_mesh` и `ATTACH_center`. Blender X=ширина, Y=высота, +Z=перед; glTF X=ширина, Z=высота, +Y=перед. World bounds min `[-0.6,-0.03,-0.4]`, max `[0.6,0.058,0.4]`; marker `[0,0.065,0]`. Меш Rx(-90°), scale=1; анимаций/morph/skin нет. Допуск Meshopt bounds ≤0.15 мм; marker и root сохраняются. Первичные кадры рекомендованы 2/5/10 м, FOV45; пороги runtime не назначались.

## Выполненные команды и доказательства

1. `python3 scripts/high-fidelity/state.py status`, `git status --short` — 0, чужие STATE/TASKS/checkpoint сохранены.
2. `blender -b --python-exit-code 1 -P art/pipeline/build_pilot.py -- --out review/HF-02/staging` и независимый `--out review/HF-02/asset/repeat` — 0. Все 13 ожидаемых результатов совпали SHA-256: `review/HF-02/asset/reproducibility.json`.
3. `npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform meshopt <plain> <meshopt>` ×3 — 0; `inspect`/`validate` каждого из 6 файлов ×12 — 0. Логи `review/HF-02/asset/lod*-*.log`.
4. `node art/pipeline/verify_pilot.mjs ~/.npm/_npx/d659fe5fabadba55/node_modules` — 0; `review/HF-02/asset/semantic-report.json` содержит все 6 SHA, карты, иерархию и bounds. PNG внутри plain/Meshopt идентичны по SHA.
5. `python3 art/pipeline/run_pilot.py --modules ~/.npm/_npx/d659fe5fabadba55/node_modules --staging review/HF-02/asset/harness-staging --evidence review/HF-02/asset/harness` — 0; `harness.log`, `harness/commands.json` — исходный полный self-check. Итоговый повтор финального источника с `--factory-startup`: та же команда с `--staging review/HF-02/asset/final-staging --evidence review/HF-02/asset/final` — 0. Все 16 GLB/PNG/JSON совпали с shared staging без его перезаписи: `factory-staging-comparison.json`. Независимые финальные13: `final/reproducibility.json`; все18 subprocess-команд и статусы0: `final/commands.json`; итоговый лог `final-harness.log`.
6. `python3 -m py_compile art/pipeline/build_pilot.py art/pipeline/run_pilot.py`, `node --check art/pipeline/verify_pilot.mjs` — 0. Проверка sharp stats девяти PNG — 0, `map-stats.json`.

Khronos Validator: 0 ошибок и предупреждений у шести файлов. INFO `NODE_EMPTY` — предусмотренный attachment; INFO `UNSUPPORTED_EXTENSION` — валидатор не проверяет payload EXT_meshopt_compression, поэтому SDK-декодирование выполнено отдельно. `meshopt` prune удалял неиспользуемые accessors; attachment сохранился. Недекодированный validate сам по себе недостаточен.

## Повторная проверка обвязки

После проверки кандидата `f298e3c3a71c2be77d6fd599cae88a65fea35a6f` добавлены проверка разных реальных каталогов и контроль свежести файлов. `run_pilot.py` прошёл сначала в пустых каталогах, затем повторно в тех же путях. Все 18 команд завершились с кодом 0. В каждом прогоне подтверждено совпадение 13 выходов двух сборок. Шесть итоговых GLB совпали с браузерным staging побайтово. В двух проверках с ошибочными входами обвязка отклонила совпадающие пути и старые файлы после успешной пустой команды Blender. [Повторная проверка](../../review/HF-02/asset/review-fix/verification.txt) · [Совпадающие каталоги](../../review/HF-02/asset/review-fix/same-directory.log) · [Старые файлы](../../review/HF-02/asset/review-fix/stale-output.log)

## Ограничения и остаточная приёмка

Самостоятельных блокеров экспорта нет. Браузер, кадры, offline, decode/warmup, regression/gate здесь не запускались по границе поручения. Их доказательства и фазовый PASS принадлежат ведущему. Текущий runtime не получает нового ассета или decoder. Размер Meshopt LOD2 больше LOD1 из-за карт; геометрические метрики не доказывают performance выигрыш. KTX2/Draco не применялись. Побайтовая воспроизводимость подтверждается GLB/PNG/JSON в одинаковой среде; не `.blend` со служебными данными и не произвольные версии Blender.

Один составной shell-вызов был отклонён автоматическим контролем из-за `rm -f` для собственного backup `.blend1`; он не исполнился, затем необходимые операции выполнены отдельно без удаления. На результаты экспорта это не влияет.

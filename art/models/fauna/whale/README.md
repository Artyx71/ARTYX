# Горбач · HF-04-005

Редактируемый параметрический Blender remaster; runtime не меняется. Вход проекта `90691c71072fa127a73951dcfec036729e661fa0`. Геометрия создаётся заново по параметрам `parameters.json`, без subdivision и без сторонних моделей. Исходный LOD1 нужен только как визуальная/габаритная опора и остаётся неизменным.

Запуск из корня репозитория:

```sh
TMPDIR=/home/artyx/.cache/artyx-hf-work/whale /home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/models/fauna/whale/build_whale.py
TMPDIR=/home/artyx/.cache/artyx-hf-work/whale /home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/models/fauna/whale/verify_whale.py
TMPDIR=/home/artyx/.cache/artyx-hf-work/whale /home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/models/fauna/whale/render_whale.py
node --experimental-strip-types art/models/fauna/whale/sample_clearance.mjs lod0
node --experimental-strip-types art/models/fauna/whale/sample_clearance.mjs lod2
```

`build_whale.py -- --staging /absolute/path` позволяет воспроизвести бинарные результаты отдельно. По умолчанию `.blend`, GLB и карты лежат в `review/HF-04/quality-whale/staging/`. В art остаются исходники и параметры. Blender 4.5.3 LTS (67807e1800cc), CPU, четыре потока. Геометрия детерминирована; seed 404005 используется только в микрорельефе карт, Cycles emission bake — один sample, margin 4, 512² PNG. `.blend` содержит обе новые сетки и упакованные изображения; LOD0 в исходнике помечен суффиксом `__LOD0`, LOD2 имеет канонические имена. При экспорте каждого отдельного LOD имена канонические. LOD1 копируется в staging только как исходный бинарный артефакт, его генерирует существующий runtime, не этот ремастер.

## Контракт Three.js

Метры, Y-up, голова −X. Blender хранит преобразование координат `[x,-z,y]`, обычный `export_yup=True` даёт исходную систему Three без дополнительных поворотов/масштаба узлов. Канонические суставы:

- `humpback_body`: root identity, две relative morph формы `WaveSin`, `WaveCos` с прежней `tailWave`; строки position/morph можно перенести прямо в исходный hull.
- `dorsal_fin`: origin `[2.16,0,0]`, вершины относительно него; переносить геометрию в существующий dorsalFin, не складывать translation дважды.
- `pectoral_0`/`pectoral_1`: empty groups `[-2.6,-.32,-1.17]` / `[-2.6,-.32,1.17]`; дочерние `pectoral_0_mesh`/`pectoral_1_mesh` — identity. Переносить geometry в существующие fin groups с теми же origin.
- `flukes`: empty `[6.36,.24,0]`; `fluke_blade_0`/`fluke_blade_1` identity, по одной relative morph форме `Flex`.
- `head_details`: root identity; все детали впереди x=−1.95, где амплитуда tailWave равна нулю.

Анимационных клипов у новых staging GLB нет: они предназначены для существующего `swimPose`, а не для конкурирующего AnimationMixer. Сэмплер клиренса вызывает именно существующие функции движения. GLSL runtime не переносится в GLB. Нормали и tangent space присутствуют; UV-развёртка цилиндрическая у поверхностей, индивидуальные ячейки у головных деталей. Ближний материал — семь PBR материалов/семь примитивов с запечёнными картами basecolor, общей normal и roughness. Дальний — один материал с цветами вершин и roughness=.62 без текстур; отдельный `humpback-lod2-pbr-comparison.glb` нужен только для сравнения материала при той же геометрии.

## Применение Meshopt

`profile_glb.mjs <node_modules glTF Transform 4.5.0>` измеряет NodeIO decode и пишет структуру plain/meshopt. CLI `meshopt --level medium` включает quantization, которая меняет локальные mesh transforms. Такой GLB нельзя присоединять напрямую к swimPose без нормализации базиса! Plain GLB уже имеют точные канонические узлы. Финальную нормализацию, выбор кодека, браузерную загрузку и реальные бюджеты ведёт координатор.

Подробные пары, manifest, SHA, воспроизводимость, inspect/validate, decode и дискретный клиренс — в `review/HF-04/quality-whale/REPORT.md` и соседних JSON. Расширение оболочки проверяется относительно нейтрального LOD1; это дополнительная проверка, а не доказательство непрерывного отсутствия столкновений.

# Природный спуск WS-03

Спуск использует шесть размещений четырёх принятых сканов `rift-wall-scans.glb`. Источник координат для приложения, рендера и измерений общий. [Контракт размещения](../../../src/widgets/ocean-experience/scene/weight-of-silence/descent-placements.json)

`node` хранит имя узла из glTF. `GLTFLoader` заменяет пробелы подчёркиваниями при загрузке. Используются исходные геометрия, UV, нормали и текстуры. `position` задаёт мировой центр в метрах, `halfExtents` задаёт локальные полугабариты до поворота, `rotation` задаёт Euler XYZ в радианах. Ось мира +Y вверх. Матрица экземпляра `T(position) · R(XYZ) · S(halfExtents / AABBHalf) · T(−AABBCenter)` использует AABB декодированных локальных вершин. Исходная трансформация узла относится к старому кадру разлома и в эту матрицу не входит. [Эталон расчёта](transform.mjs)

Камера берётся из действующей функции `expeditionCameraPose`. На стенде сканы спуска и монолиты скрыты при `t=0`. При повторном использовании материала сохраняются `DoubleSide`, карты PBR и нормали. Дополнительных загрузок GLB для спуска нет. Источник Rock Face 01/02 — Dario Barresi, Coastal Cliff 01/02 — Rob Tuytel и Rico Cilliers. Все четыре уже приняты с лицензией CC0-1.0. [Реестр Asset Redesign](../../../docs/asset-redesign/ASSET_SOURCES.md) · [Подготовка фактических GLB](../../../docs/asset-redesign/AR-05.md)

## Воспроизведение

Запуск из корня репозитория. Нужны Node 22, зависимости репозитория, Chromium и Blender 4.5.3. Декодер использует локальные `@gltf-transform/core` и `@gltf-transform/extensions` из установленного инструментария Asset Redesign.

```bash
WS_DESCENT_TOOLS=/home/artyx/.npm/_npx/d659fe5fabadba55/node_modules
WS_DESCENT_BLENDER=/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender
WS_DESCENT_TMP=$(mktemp -d)
WS_DESCENT_OUT=review/WS-03/descent
mkdir -p "$WS_DESCENT_OUT"
node --experimental-strip-types art/weight-of-silence/monoliths/sample-camera.mjs "$WS_DESCENT_OUT/camera.json"
node art/weight-of-silence/descent/decode.mjs "$WS_DESCENT_TOOLS" "$WS_DESCENT_TMP/decoded.json"
"$WS_DESCENT_BLENDER" -b -t 2 -noaudio -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/descent/measure.py -- \
  "$WS_DESCENT_TMP/decoded.json" "$WS_DESCENT_OUT/camera.json" "$WS_DESCENT_OUT/geometry-report.json"
```

Для кадров нужен ранее собранный `review/WS-03/monoliths/monoliths.glb`. Поднять `python3 -m http.server 4312 --bind 127.0.0.1` из корня репозитория, затем снять PNG командой ниже в отдельном терминале. `WS_DESCENT_DIAGNOSTIC=1` добавляет виды базового разлома и переиспользованных сканов по отдельности. `WS_DESCENT_CHROMIUM` позволяет задать путь к браузеру.

```bash
WS_DESCENT_DIAGNOSTIC=1 node art/weight-of-silence/descent/capture.mjs \
  http://127.0.0.1:4312 review/WS-03/descent/final
```

[Отчёт, кадры и измерения](../../../review/WS-03/descent/report.md)

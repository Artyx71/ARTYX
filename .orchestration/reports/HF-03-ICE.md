# HF-03-003 · Ледник · попытка 1/4

**Результат:** геометрический pass готов; координатор подтвердил парные runtime кадры S0/S1/1.480b/S2 W/P. GLB перенесён из staging в `public/models/iceberg.glb` после локальных проверок и просмотра парных кадров. Фазовый PASS не назначен: холодный старт, warmup и полные регрессии ведёт координатор.

Вход: `9d50d5f5461fd66392714e7cc95bbadca4f5c6d5`; принятая HF-02: `a1aab4ef416f0da21919a1eddffed0354144fc26`. Новый commit не создавался. Baseline GLB SHA-256 `1ac7c9c3c976023537816c4fc95c680da4285a40e87378dadbd1c1565ac7c912`; новый GLB `58ecf6162de473e83bacd78d16ff82b39aef1c9307768582f43bd10b595830f9`.

## Изменение и контракт

В исходную кольцевую сетку добавлены прерывающиеся наклонные пласты, подрезы с резким верхом и мягким дном, отдельные мезотрещины и соседние плоскости скола. Детали вынимают материал по XZ; Y не меняется. Waterline guard сохраняет локальный пояс ±1.5 м целиком, ограничители сохраняют экстремумы и концы. У трёх мелких исходных складок первоначальная выемка разворачивала нормали: детерминированный локальный ограничитель уменьшает глубину до отклонения нормали не более 72.5°. Финальная проверка float32 даёт 0 развёрнутых граней, минимум cosine 0.36873.

Изменено 3473/14560 вершин (23.85%). Максимальная выемка 0.850001 м, среднее смещение по всей сетке 0.021544 м. Объём 19051.9895 → 18952.9071 м³, −0.5201%. Общий массив и главный силуэт сохранены; крупные исходные гребни и уступы не заменялись. Сохраняется триангуляция, 0 новых primitives/draw calls; отражение использует ту же geometry. Нет новых прозрачных слоёв.

| Контракт | До / после |
|---|---|
| GLB bytes | 524956 / 524956, рост 0% |
| Upload / mesh vertices | 14560 / 14560, без UV split |
| Треугольники | 29116 / 29116 |
| Nodes / meshes / primitives | 1 / 1 / 1 в обеих версиях |
| POSITION/NORMAL | Сохранены; нормали пересчитаны тем же алгоритмом |
| Bbox min | `[-18.7546195984, -41.1068420410, -13.2554616928]`, точно совпадает |
| Bbox max | `[22.7485485077, 16.8807373047, 12.9539270401]`, точно совпадает |
| Origin / transform / оси | `[0,0,0]`, identity, метры, glTF Y-up; без изменений |
| Node | `Ice mass`, первый непосредственный child, без дополнительных родителей |
| Материалы / текстуры GLB | 0 / 0 в обеих версиях |
| UV / tangents / morph / skins / clips / attachments | Отсутствуют в обеих версиях |
| Индексы / Y | Побитно совпадают |
| Топология | Замкнутая, 0 nonmanifold edges, 0 inconsistent directed edges, 0 degenerate triangles |

Потребитель `Environment.tsx` получает `asset.scene.children[0].geometry`, использует world-space `Ice` shader и три трансформа из `layout.ts`; TS/шейдеры/раскладка/текстуры не менялись. Существующие микротрещины и normal-карты остаются в этом shader. Новые UV или bake не нужны для данного мезорельефа. LOD не вводился: изменение работает в существующем едином бюджете, экспериментальный потолок 150k не использован.

## Кадры, геометрия и проход

Просмотрен [парный лист](../../review/HF-03/ice/geometry-before-after.jpg): слева baseline, справа candidate, сверху общий массив, затем zoom подводной грани и надводный гребень. На общем плане масса совпадает, на zoom появились различимые подрезы и диагональные швы; мелкие треугольные тени у окончания сколов требуют проверки целевой экранной проекции. Исходные PNG: `baseline-{whole,face,crest}.png` и `staging-{whole,face,crest}.png`. Это **техрендер**, без оптики воды и runtime shader, не доказательство художественного совпадения S0/S1 с референсами.

Техрендер: Blender 4.5.3 LTS, hash `67807e1800cc`, Cycles CPU, 4 threads, 16 samples, denoise, seed2049, Standard, 800², orthographic. Одинаковые камера/свет/материал в парах; точные значения в [render-settings.json](../../review/HF-03/ice/render-settings.json), исходник `render_compare.py`. Материал собственного техрендера не экспортируется в production.

[CPU clearance](../../review/HF-03/ice/clearance.json): 802 позиции камеры S0–S4, W/P, шаг .01; минимум расстояния 29.92836 → 29.94666 м, 0 inside. Семь контрольных маркеров горбача: −4…240 с, шаг .5 с, 3423 samples, минимум 2.085108 м в обеих версиях. Дополнительно реальные 28907 vertices горбача после `swimPose` на каждом из t=96.5/214.5/215/215.5 с: 115628 samples, минимум 4.242705 → 4.242731 м.

Исходная диагностика ближайшей нормали давала 117 ложных знаков для реальных вершин; одиночный BVH ray давал 40/39 разрозненных inside. Эти сигналы проверены тремя направлениями (majority 0 inside) и независимым double-precision winding для всех подозрительных samples. В winding **0 inside** обеих версий; максимальный |winding| ≤1.3e−16. Подтверждённого исходного дефекта или нового пересечения не найдено. Ранние проваленные диагностические логи сохранены; их нельзя выдавать за подтверждённый клипинг. Выборочные vertices не заменяют непрерывную проверку всей анимации и живого S2.

Координатор дополнительно снял и просмотрел [парные runtime кадры](../../review/HF-03/ice-compare/ice-contact.jpg) на принятой fixture build `UDYnNSIU4Ht-4Be4vwEYa`, фиксированное время **t=2.45 с**, candidate HTTP SHA-256 совпадает с `58ecf616…`. 18 кадров W/P, metadata pose/DPR/buffer/depth совпадают, capture exit0; [численное сравнение](../../review/HF-03/ice-compare/pair-difference.txt), [scene](../../review/HF-03/ice-compare/scene/). По осмотру координатора в S1/1.480b читаются слои и сколы, положение ватерлинии, масса, кит и фон сохранены. Это парная проверка ассета в принятой fixture, её не следует подменять утверждением о свежей полной production-сборке или измеренном warmup.

## Восстановление и команды

Канонический воспроизводимый исходник: `src/widgets/ocean-experience/scene/environment/build_iceberg.py`. Все входы — числовые константы, случайных выборок нет. `--output` позволяет staging, `--blend` явно сохраняет исходник только по указанному пути. Старый неявный экспорт в `art/models/iceberg.blend` убран, чтобы запуск не писал вне scope. Редактируемый [iceberg.blend](../../review/HF-03/ice/staging/iceberg.blend) создан из нового GLB; генератор является исходником точной геометрии. Blender import сохраняет штатный переход glTF Y-up → Blender Z-up; GLB не переэкспортирован через Blender.

Из корня репозитория, Blender путь `~/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender`:

```sh
python3 src/widgets/ocean-experience/scene/environment/build_iceberg.py --output review/HF-03/ice/staging/iceberg.glb
blender -b --factory-startup --python-exit-code 1 -P src/widgets/ocean-experience/scene/environment/build_iceberg.py -- --output review/HF-03/ice/staging/repeat.glb --blend review/HF-03/ice/staging/iceberg.blend
python3 review/HF-03/ice/compare.py
blender -b --factory-startup -t 4 --python-exit-code 1 -P review/HF-03/ice/render_compare.py
node --experimental-strip-types review/HF-03/ice/sample_routes.mjs
node --experimental-strip-types review/HF-03/ice/sample_whale.mjs
blender -b --factory-startup -t 2 --python-exit-code 1 -P review/HF-03/ice/clearance.py
bash scripts/high-fidelity/asset.sh public/models/iceberg.glb 524956
```

Все финальные команды выше: **exit 0**. Python и Blender генерация дали идентичный SHA-256; `final-repeat.glb` после последней правки исходника также побитно совпал. `compare.py`: PASS. `asset.sh`: inspect + Khronos validate, **0 errors / 0 warnings / 0 infos** у baseline, staging, production. Полные логи и статусы: [commands.json](../../review/HF-03/ice/commands.json), `baseline/inspect-validate.txt`, `staging/inspect-validate.txt`, `production-inspect-validate.txt`, `rebuild.log`, `render.log`, `clearance.log`. Первые ошибки локального прототипа (3 inverted faces, отсутствие World у factory-empty renderer, нестабильный single-ray diagnostic) исправлены и явно записаны в commands.

Отдельно: `node --experimental-strip-types --test src/widgets/ocean-experience/scene/creatures/whale.test.mjs`: **4/4 PASS** (`whale-test.txt`), проверяет контракт движения, не коллизию льда. npm gate/build/browser не запускались согласно поручению.

glTF Transform CLI **4.5.0**, существующий offline cache: `dedup` → `prune` дали 524984 bytes, +28 bytes сериализации без снижения 29116 tris/14560 vertices. Оба exit0, optimized GLB validate чистый; варианты оставлены в staging, production использует меньший plain GLB. Meshopt/KTX2/Draco не введены: runtime loader не подключает соответствующие декодеры; новый decoder/offline контракт не оправдан этой правкой. Decode и warmup не измерялись в техрендере.

## Авторство и ограничения

[Лицензия/происхождение](../../review/HF-03/ice/LICENSE.md), [проверенные авторы карт](../../review/HF-03/ice/material-provenance.json). Оригинальная геометрия ARTYX, внешняя открытая лицензия владельцем не назначена. Existing `firn.webp`: Snow 02 — Rob Tuytel; `cleavage.webp`: Marble Cliff 03 — Amal Kumar, обе Poly Haven CC0-1.0. Авторы подтверждены API, [лицензия](https://polyhaven.com/license) разрешает модификацию/распространение без обязательной атрибуции. Новых сторонних ресурсов нет. Дата первоначального скачивания existing карт неизвестна; дата проверки 2026-11-29. Реестр `art/ASSET_REGISTER.md` не изменён, запись предназначена для координатора.

Конкретных блокеров геометрии нет. **Остаётся обязательная приёмка координатора**: обратный ход и непрерывное погружение, обе ветки/всплытия, отражение, загрузка и прогрев на принимаемом SHA. Парные S0/S1/1.480b/S2 W/P уже подтверждены координатором на fixture выше. Локальный guard ±1.5 м задан в координатах главного меша; у масштабированных копий остаются исходные Y и transforms, а возможное малое изменение линии горизонтального сечения нужно осмотреть в browser. Без этой проверки нельзя объявить фазовый PASS, отсутствие любых клипингов или измеренный performance. Новых коммитов, общих state/task/asset-register изменений и публикаций исполнитель не делал.

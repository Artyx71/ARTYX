# Larus argentatus · HF-04-012

Самостоятельный Blender close remaster и низкий LOD2 с шестью сочленёнными геометрическими частями. Вход `acd28a78c2d551092976d62af9083f2efe29ca7f`. Исходный distant 5880 используется как LOD1 без перемоделирования. `inputs/gull-legacy.ts` — только генератор чайки и его зависимости, извлечённые из указанного SHA; сценарий и приложение не импортируются.

Восстановление из корня:

```sh
node --experimental-strip-types art/models/fauna/gull/export_reference.mjs
TMPDIR=/home/artyx/.cache/artyx-hf-work/gull /home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/models/fauna/gull/build_gull.py
node --experimental-strip-types --test art/models/fauna/gull/verify_gull.mjs
TMPDIR=/home/artyx/.cache/artyx-hf-work/gull /home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/models/fauna/gull/render_gull.py
python3 art/models/fauna/gull/pairs.py
```

`build_gull.py -- --staging /absolute/path` создаёт повторную сборку; неизменённый LOD1 читает из выбранного staging либо основного review staging. `compare_rebuild.py` сравнивает с `/home/artyx/.cache/artyx-hf-work/gull/repeat`. `profile_glb.mjs <node_modules glTF Transform 4.5.0>` измеряет SDK чтение plain/Meshopt без GPU.

В art только исходники/параметры/вход. Все GLB, packed `.blend`, карты и доказательства — `review/HF-04/quality-gull/`. В `.blend` LOD0 помечен `__LOD0`, LOD1 `__LOD1`, LOD2 имеет канонические имена. Все три модели самостоятельны, root скрытых вариантов выключен для рендера; редактируются реальные сетки/UV/материалы. Сетка создаётся из поверхностей груди/головы, профилей корня и кисти, линзовидных асимметричных опахал и соприкасающихся перекрывающихся кроющих, без subdivision. UV-швы получают совместные пространственные нормали.

Ближний: шесть PBR материалов, шесть basecolor и roughness карт, одна общая авторская tangent normal, 512² PNG. Body/head матовые, глаза/клюв менее шероховаты. Albedo/Roughness запекаются Cycles CPU emission, 1 sample, margin 3. Микронормаль детерминированная слабая UV-фактура, без запечённых граней основной сетки. Дальний использует один vertex-color материал roughness=.81 без карт. Blender 4.5.3 LTS / 67807e1800cc, четыре потока. Случайных геометрических выборок нет; seed 404012 — идентификатор параметров.

## Согласованные имена и базисы

Three.js метры, голова −X, Y-up. Blender хранит `[x,-z,y]`, glTF экспортируется обычным `export_yup=True`, unit scale. Root `Gull_LOD0/1/2` identity. Остальные имена одинаковы для каждого отдельного GLB:

| Узел | Parent | Bind translation Three |
|---|---|---|
| gull_body_mesh | root | [0,0,0] |
| gull_wing_0 | root | [-.055,.047,-.087] |
| gull_wing_1 | root | [-.055,.047,.087] |
| gull_hand_0 | gull_wing_0 | [-.128,.105,-.51] |
| gull_hand_1 | gull_wing_1 | [-.128,.105,.51] |
| gull_tail | root | [.24,.014,0] |
| gull_wing_0_mesh / gull_wing_1_mesh | соответствующий wing | [0,0,0] |
| gull_hand_0_mesh / gull_hand_1_mesh | соответствующий hand | [0,0,0] |
| gull_tail_mesh | gull_tail | [0,0,0] |

Bind rotations identity, scale=[1,1,1]. Neutral world: wrist 0 [-.183,.152,-.597], wrist 1 [-.183,.152,.597]; остальные группы совпадают с локальными координатами. Точная Float32 сериализация и world matrices — `contract-report.json`. Геометрии копируются в существующие groups без повторного сложения pivots. Новых морфов/скинов/клипов нет — цикл остаётся групповой.

Знак side у 0 равен −1, у 1 +1:

```text
wing.rx = side * (-.15 + .52 * burst * sin(beat))
hand.rx = side * (.14 + .34 * burst * sin(beat - .86))
hand.ry = side * (.015 + .17 * burst * (.5 + .5*cos(beat)))
tail.rz = .055*sin(a) + .06*burst*cos(beat-.7)
```

Фиксированные кадры используют a=.5, glide burst=0/beat=0, два маха burst=1/beat=π/2 и3π/2. Это контроль суставов, не замена полю ветра/траектории. Все 20 первостепенных и 11 рулевых художественного исходного веера сохранены в новых моделях; низкий LOD2 объединяет второстепенные и кроющие в несущую поверхность. Нейтральный bind и планирование различаются: планирование уже содержит приведённые повороты wing/hand.

Meshopt `--level medium` включает quantization с изменением локального базиса мешей. Его нельзя подключать без нормализации decoded coordinates через source.matrixWorld и inverse канонического bind. Ведущий подтвердил эту процедуру. Plain GLB сохраняют согласованные origin/axes. Декодеры/runtime в этой задаче не менялись.

## Дополнительная детализация HF-04

Текущий LOD 0 содержит 49 616 треугольников при цели 50 000. Прежний LOD 0 на 23 848 сохранён для сравнений. Дополнительные поверхности формируют объёмные стержни маховых и рулевых перьев, локальные вырезы опахала, перекрывающие перья по бокам груди и отдельное крылышко из трёх перьев у каждого запястья. Корень, кисть, хвост и все pivots сохраняют прежний групповой цикл. LOD 1 и LOD 2 побайтно повторяют предыдущую сборку.

Артефакты находятся в `review/HF-04/double-detail/gull/`. `build_gull.py -- --staging <каталог> --evidence <каталог>` сохраняет GLB и packed исходник в выбранных каталогах. Для повторной сборки использован отдельный `repeat`, сравниваемый командой `compare_rebuild.py <evidence> <repeat>`. `verify_gull.mjs --evidence <evidence>` запускается через `node --experimental-strip-types` и проверяет суставы и обновлённый бюджет. `profile_glb.mjs <modules> <evidence>` принимает тот же каталог для SDK-декодирования.

Нейтральные пары `render_detail.py -- --before <прежний plain GLB> --after <новый plain GLB> --evidence <studio>` показывают фазы up/down в трёх четвертях, снизу и в крупном плане кисти. Cycles CPU, 24 samples, два потока, Standard, без denoise, тумана и compositor. Готовые кадры `before` переиспользуются. `--detail-only` переснимает крупности крыла.

## Уточнение полёта и LOD 0 до 100 000

Поручение FAUNA-V2 использует цель 100 000 треугольников. Фактический LOD 0 содержит 99 344 треугольника, восемь примитивов и восемь материалов. Более частые перекрывающиеся кроющие закрывают плечо, грудь и кисть, а объёмные опахала и рахисы получают дополнительные точки для кривизны и вырезов края. Subdivision-модификатор в генераторе отсутствует.

Между плечом и запястьем добавлены `gull_elbow_0/1`. Их translations относительно плеча равны `[-.095,.069,±.265]`. Запястье теперь дочернее локтю и имеет local translation `[-.033,.036,±.245]`. Нейтральные мировые положения запястий, общий размер, оси и root сохраняются. LOD 0 разделяет старые inner-wing поверхности на плечо и предплечье с перекрывающим оперением. LOD 1 и LOD 2 сохраняют прежний контракт для архивного сравнения, активная сцена загружает только LOD 0.

`gull-motion.ts` задаёт 2,8–3,2 взмаха в секунду, более короткий рабочий ход и сложение локтя/кисти при возврате. Паузы планирования зависят от общего времени, индивидуальной фазы и существующего ветра. Небольшие независимые поправки кисти и хвоста связаны с креном. Птицы сохраняют текущие траектории и пространственные источники голоса. Частоты, амплитуды и доля рабочего хода являются художественной настройкой полёта в сцене, основанной на наблюдениях за чайками.

По наблюдениям и экспериментам Larus сгибание локтя меняет поперечную кривизну крыла и устойчивость при планировании, а сочетание взмахов и парения зависит от среды. Ритм выбран с учётом опубликованного среднего 3,26 Гц для изученных полётов Larus fuscus. Референсы просмотрены 2026-11-30. [Harvey et al., 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6364660/) · [Shamoun-Baranes et al., 2016](https://doi.org/10.1098/rstb.2015.0395) · [Serres et al., 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6833325/)

Воспроизведение из корня репозитория, где `$BLENDER` указывает на Blender 4.5.3 LTS, а `$GLTF_MODULES` на установленный `node_modules` glTF Transform 4.5.0.

```sh
node --experimental-strip-types art/models/fauna/gull/export_reference.mjs
"$BLENDER" -b -t 2 --python-exit-code 1 -P art/models/fauna/gull/build_gull.py -- --evidence review/FAUNA-V2/gull --staging review/FAUNA-V2/gull/staging
node art/models/fauna/gull/pack_lod0.mjs "$GLTF_MODULES" review/FAUNA-V2/gull
node --experimental-strip-types art/models/fauna/gull/verify_gull.mjs --evidence review/FAUNA-V2/gull
node --experimental-strip-types art/models/fauna/gull/verify_motion.mjs review/FAUNA-V2/gull
```

Packed `.blend`, plain GLB, карты, контракт и движение находятся в `review/FAUNA-V2/gull/`. Сжатие даёт 1 289 168 байт против 3 808 428 байт plain, сохраняет пиксели карт, joints и число треугольников. Первый SDK decode на этой машине занял 19,8 мс. Проверка 30 секунд при 240 выборках в секунду подтвердила конечные углы семи суставов и непрерывность поз.

`render_detail.py` принимает `--motion-poses`, `--phases` и `--views`. Парные кадры в `studio/` сняты одной ортографической камерой при одинаковом масштабе, Standard, Cycles CPU, 24 samples и двух потоках, без тумана, denoise и compositor. При `--motion-poses` каждая колонка воспроизводит собственную анимацию в те же моменты времени. Кадры показывают и изменение сетки, и переработанный цикл полёта. Браузерные доказательства интеграции добавляются ведущим после общей сборки сцены.

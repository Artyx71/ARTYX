# Горбач · FAUNA-V2

Текущий LOD 0 содержит 317 256 треугольников после выборочной детализации. Геометрические складки локализованы у основания грудных плавников, у окончания горловых складок и хвостового стебля. Обновлены сечения плавников, физическая кромка и формы бугорков. LOD 1 и LOD 2 сохраняют прежние значения.

В `.blend` и GLB сохранён семикостный позвоночник с весами поверхности корпуса. Runtime привязывает SkinnedMesh к той же цепи, прикрепляет спинной плавник и хвост к осевым костям. Фаза сгиба запаздывает к хвосту, а амплитуда уменьшается на свободном ходу. Крен и асимметрия грудных плавников следуют кривизне существующего мирового маршрута. Исходные часы прохода и звуковые события сохраняются.

При Meshopt-квантизации восстановление координат skinned-меша учитывает inverse bind matrices. Контракт проверяется реальным FaunaLoader, нормализованными весами, семью костями и конечностью деформированных точек в четырёх позах. Нейтральные Blender-кадры и позы восстановлены из матриц действующего runtime. Доказательства находятся в `review/FAUNA-V2/whale/`.

```sh
whale_output=review/FAUNA-V2/whale
whale_modules=/home/artyx/.npm/_npx/d659fe5fabadba55/node_modules
whale_blender=/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender
"$whale_blender" -b -t 2 --python-exit-code 1 -P art/models/fauna/whale/build_whale.py -- --staging "$whale_output/staging" --output "$whale_output"
node art/models/fauna/whale/encode_detail.mjs "$whale_modules" "$whale_output"
node art/models/fauna/whale/verify_detail.mjs "$whale_modules" "$whale_output"
node --experimental-strip-types art/models/fauna/whale/verify_motion.mjs "$whale_output"
"$whale_blender" -b -t 2 --python-exit-code 1 -P art/models/fauna/whale/render_motion.py
ARTYX_GLTF_MODULES="$whale_modules" ARTYX_WHALE_EVIDENCE="$PWD/$whale_output" node --experimental-strip-types art/models/fauna/whale/sample_clearance.mjs lod0
```

Первые before-кадры требуют сохранённый plain-экспорт принятого LOD 0 на 273 056 треугольников в `before/humpback-lod0-plain.glb`. Все кадры сняты без тумана, денойзера и постобработки, с одинаковой камерой и нейтральным светом. В renderer можно передать `--after-only` для пересъёмки новой геометрии.

Исследование частоты гребков и движения опубликовано у [Gough et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC8317509/), а роль грудных плавников и крена при манёвре описана у [Nemeth et al.](https://pubmed.ncbi.nlm.nih.gov/40827721/). Художественный цикл ARTYX использует эти наблюдения при сохранении постановочного темпа около 0,194 Гц.

# Горбач · HF-04

## Дополнительная детализация по требованию владельца

Текущий `parameters.json` задаёт 273 056 треугольников LOD 0, 91,0% ориентира 300 000. Предыдущий LOD 0 содержал 146 872. Сетка формирует выпуклый профиль нижней челюсти и лопаточного участка, локальный валик и узкую борозду горловых складок, дополнительную кривизну хвоста и плавников. Головные бугорки получили неравномерный кожный ободок, отдельные известковые обросты имеют стенки, пластины и углублённое устье. Все новые детали создаются условно для LOD 0. Отдельный LOD 2 сохраняет 9 088 треугольников, LOD 1 — существующие 51 762.

Для нового сравнения используется предыдущий LOD 0 на входном SHA `5d2e31f5a7ba545b5ac3d2f469b6fc3743df57c0`. Его plain и опубликованный GLB сохранены в `review/HF-04/double-detail/whale/before/`. Прежний LOD 1 служит дополнительной проверкой оболочки. Исходник LOD 1 восстанавливается существующим генератором проекта и хранится в проверенном локальном архиве по `reference_glb`.

Команды текущей версии из корня проекта

```sh
whale_evidence="$PWD/review/HF-04/double-detail/whale"
whale_blender=/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender
whale_modules=/home/artyx/.npm/_npx/d659fe5fabadba55/node_modules
export TMPDIR=/home/artyx/.cache/artyx-hf-work/whale-double
"$whale_blender" -b -t 4 --python-exit-code 1 -P art/models/fauna/whale/build_whale.py -- --staging "$whale_evidence/staging" --output "$whale_evidence"
"$whale_blender" -b -t 4 --python-exit-code 1 -P art/models/fauna/whale/verify_whale.py -- --staging "$whale_evidence/staging" --output "$whale_evidence"
node art/models/fauna/whale/encode_detail.mjs "$whale_modules" "$whale_evidence"
node art/models/fauna/whale/verify_detail.mjs "$whale_modules" "$whale_evidence"
node art/models/fauna/whale/check_runtime_detail.mjs "$whale_evidence"
"$whale_blender" -b -t 4 --python-exit-code 1 -P art/models/fauna/whale/render_detail.py -- --staging "$whale_evidence/staging" --output "$whale_evidence"
python3 art/models/fauna/whale/pairs_detail.py "$whale_evidence"
ARTYX_WHALE_EVIDENCE="$whale_evidence" node --experimental-strip-types art/models/fauna/whale/sample_clearance.mjs lod0
ARTYX_WHALE_EVIDENCE="$whale_evidence" node --experimental-strip-types art/models/fauna/whale/sample_clearance.mjs lod0 271.17
"$whale_blender" -b -t 2 --python-exit-code 1 -P art/models/fauna/whale/build_whale.py -- --staging "$whale_evidence/repeat" --output "$whale_evidence/repeat-evidence"
python3 art/models/fauna/whale/compare_rebuild.py --output "$whale_evidence" --repeat "$whale_evidence/repeat"
```

`encode_detail.mjs` создаёт финальный Meshopt medium GLB и проверяет все lossless WebP по декодированным пикселям. `verify_detail.mjs` сверяет мировые точки после квантования, число морфов и точность исходных WaveSin/WaveCos/Flex. `check_runtime_detail.mjs` загружает публичный формат существующим FaunaLoader и сверяет 121 позу привязанного `swimPose` с прежним LOD 0. Текстуры в этом CPU-контракте представлены заглушкой, изображения проверяются отдельно.

Нейтральные пары создаются при 1200×800, Cycles CPU, 48 samples, Standard, без тумана, denoise и compositor. У before/after совпадают камера, освещение, масштаб и фаза. Отчёт текущей версии — `review/HF-04/double-detail/whale/REPORT.md`.

## Первоначальный процесс HF-04-005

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

# HF-00-001 — инвентарь baseline

**Результат:** инвентаризация выполнена по production baseline `594951c8d8dee79f9c597cb73e3f951c86d2079e` (ветка `feat/high-fidelity`). Вход поручения и HEAD: `7ffa50c0aa03e7022065587f5e8fbc69cf568849`. `594951c` — предок входного SHA. Фаза не принимается этим отчётом.

Рабочее дерево в начале имело пользовательские/координаторские изменения в `.orchestration/STATE.json`, `.orchestration/TASKS.json`, `.orchestration/checkpoints/hf-00-001-start.json` и `next-env.d.ts`; они не изменялись. Все производственные пути в отчёте проверены через baseline tree/исходники. Нет подтверждения, что браузерный проход baseline воспроизводим: штатный gate, кадры и E2E выполняет координатор отдельно.

## Архитектура и соответствие инвариантам

- Один клиентский `Experience` владеет входом, видео лоадера и состоянием звука; `Ocean` управляет одной сценой R3F/Three и предзагрузкой шести публичных GLB. `GLTFLoader` работает без подключённых Meshopt/KTX2/Draco декодеров (ASSET_PIPELINE). Карта подводной геометрии собирается из компонентов `scene/environment`, `scene/creatures`, `scene/wreck`, `scene/water`.
- Публичные модели в baseline: `amber-buoy.glb`, `iceberg.glb`, `coastal-shelf.glb`, `rift.glb`, `wreck-exterior.glb`, `wreck-interior.glb`. Судно загружается двумя частями; код адресует имена-маркеры, клипы и отдельные части, поэтому слепое объединение/prune может повредить контракт.
- Фауна принципиально **процедурная в runtime**: `anatomy.ts`, `fish.ts`, `jelly.ts`, `Creatures.tsx` создают меши/инстансы и анимацию при старте сцены. Пять GLB из `scene/creatures/export-models.mjs` и `art/models/fauna/` — архив/редактируемый исходник, не загружаемые runtime ассеты. Это соответствует `scene/creatures/REGISTER.md`.
- Остальная процедурная/динамическая геометрия: поверхность воды (`Water.tsx`), горизонт/небо, береговые и донные формы, взвесь/частицы (`Environment.tsx`), льдины (`DriftIce.tsx`), колонии/криль (`Benthos.tsx`, `Krill.tsx`), подсветка разлома/медузы (`RiftGlow.tsx`, `Rift.tsx`), кривые/кабели судна (`Wreck.tsx`). Текстуры/освещение подключаются отдельно от GLB.
- **Сонар:** требование «сопоставить сонар с фактическими элементами» присутствует в ACCEPTANCE и CINEMATIC_SCRIPT, но поиск по baseline `src` и SPEC не обнаружил компонента или управления с именем sonar/сонар. Есть глубиномер, индикатор состояния/сигналы и аудиослой `pulse`; подтверждённое описание в `docs/high-fidelity/ENVIRONMENT.md`. Соответствие «сонар = pulse/индикаторы» не доказано; продуктовая семантика остаётся открытой. Не добавлять отдельный sonar без постановки.
- Другие инварианты из ACCEPTANCE (49 м/115 м, обратный ход, оба всплытия, повторное погружение, доступность/контакты) этим статическим инвентарём не проверялись.

## Графические, видео и звуковые ресурсы

| Класс | Baseline-состав | Отмеченное происхождение/ограничение |
|---|---|---|
| Видео лоадера | `public/intro/buoy-wide.mp4`, `buoy-tall.mp4` (ориентационные варианты одного буя) | Реестр говорит, что это немые клипы ARTYX, сняты из той же сцены буя; source-файлы/команды композитора не перечислены в реестре. |
| Текстуры в `public/textures` | `cleavage.webp`, `firn.webp`, `polar-sky.webp`, `polar-sky-2k.webp`, `shingle.webp`, `overcast-light.hdr` | Реестр указывает CC0 источники Poly Haven: Marble Cliff 03, Snow 02, Mud Road Pure Sky, Kloofendal Overcast Pure Sky, Coast Sand Rocks 02. `overcast-light.hdr` — runtime light map; `polar-sky*` — подготовленная экспозиция неба. |
| Материальные карты | `art/models/cc0/*.{jpg,json}` и `art/models/*.jpg/png` | `art/models/REGISTER.md` документирует три CC0 набора Rob Tuytel и оригинальную графику журнала/штормовки. `SOURCES.json` содержит URL/source records; отдельные карточки не содержат даты получения и сведений о разрешении распространять исходники. |
| Звуки | `drone.ogg`, `metal.ogg`, `pulse.ogg`, `surface-swell.ogg` | Реестр заявляет оригинальную генерацию ARTYX (`art/audio/generate.py`, `surface.py`) и синтез Web Audio без сторонних семплов. В baseline `Experience` заранее вызывает `prepareAudio()` при обычном motion, то есть скачивает Ogg до жеста; сетевое получение отделено от старта аудио. Сам `Mix`/`AudioContext` включается обработчиком кнопки по жесту. E2E `tests/release.spec.ts` после готовности сцены блокирует сеть, кликает «Включить звук» и проходит обе ветки со всплытием. Значит offline-критерий покрывает готовые байты, но не обещает загрузить звук в первой offline-сессии до prefetch. |
| Постеры | desktop, UHD и portrait `public/posters/**` | Реестр описывает 12 сценических видов, получаемых `scripts/capture.mjs`; не самостоятельный исходный материал. |

`art/ASSET_REGISTER.md` документирует для берегового скана CC0 Poly Haven, для разлома — Rock Face 03 (Dario Barresi) и Coast Land Rocks 02 (Rico Cilliers), для льда/неба/дна — перечисленные выше CC0 источники. Буй, лёд, судно, фауна и аудио заявлены как оригинальные ARTYX. Реестр полезен как сводка, но отдельные строки не везде указывают дату получения, точные версии/хэши источника, атрибуцию (где применимо), разрешение выкладки исходника и производных либо команды восстановления. `ASSET_PIPELINE` требует такие данные для каждого изменяемого/нового ассета; это пробел документации, а не доказательство нарушения лицензии.

## Проверка шести baseline GLB

Бинарные файлы извлечены командой `git show <baseline>:<path>` в `review/HF-00/inventory/`. `git hash-object` каждого совпал с Git blob baseline. Размеры ниже точные; исходные `gltf-transform inspect` и `validate` сохранены в полном логе.

| Файл | Байты | Inspect/validate |
|---|---:|---|
| `amber-buoy.glb` | 624,384 | ошибок нет; 1 `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE`, 6 `UNUSED_OBJECT` |
| `coastal-shelf.glb` | 1,080,392 | ошибок нет; 1 `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE` |
| `iceberg.glb` | 524,956 | ошибок и предупреждений нет |
| `rift.glb` | 4,847,108 | ошибок нет; 1 `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE` |
| `wreck-exterior.glb` | 5,000,800 | ошибок нет; 3 `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE`, 21 `UNUSED_OBJECT` |
| `wreck-interior.glb` | 2,630,164 | ошибок нет; 4 `MESH_PRIMITIVE_GENERATED_TANGENT_SPACE`, 19 `UNUSED_OBJECT` |

Сумма публичных GLB: 14,707,804 байт (14.0 MiB). Метрики ниже агрегированы из accessor-ов/таблицы `inspect`; upload vertices — оценка инструмента при однократной загрузке каждого accessor, render vertices — vertex-shader invocations за проход без cache. Треугольники посчитаны как индексы / 3 для triangle primitives. Сводка не заменяет `renderer.info` реального маршрута.

| GLB | Meshes / primitives | Сумма position vertices | Inspect upload vertices | Inspect render vertices | Triangles |
|---|---:|---:|---:|---:|---:|
| amber-buoy | 7 / 7 | 10,654 | 10,654 | 49,176 | 16,392 |
| coastal-shelf | 1 / 1 | 6,166 | 6,166 | 27,000 | 9,000 |
| iceberg | 1 / 1 | 14,560 | 14,560 | 87,348 | 29,116 |
| rift | 1 / 1 | 98,321 | 98,321 | 152,535 | 50,845 |
| wreck-exterior | 3 / 25 | 98,324 | 98,324 | 167,616 | 55,872 |
| wreck-interior | 4 / 29 | 30,364 | 30,364 | 51,993 | 17,331 |

`GENERATED_TANGENT_SPACE` означает, что при normal map tangent space будет генерироваться runtime и переносимость может зависеть от реализации; предупреждения `UNUSED_OBJECT` требуют проверки маркеров/потребителей до удаления. Это исходные предупреждения baseline, не исправлялись. Для каждого GLB отдельно запущен `bash scripts/high-fidelity/asset.sh <baseline-copy>` без pipeline: команда завершилась с exit 0 для всех 6 файлов.

## Команды и доказательства

- `python3 scripts/high-fidelity/state.py status` — PASS; сообщает HF-00 / HF-00-001 и входную ветку.
- `git rev-parse HEAD` — `7ffa50c0aa03e7022065587f5e8fbc69cf568849`; `git merge-base --is-ancestor 594951c... 7ffa50c...` — exit 0.
- `git show 594951c...:public/models/<name>.glb` — извлечение шести точных baseline GLB; `git hash-object` совпал с baseline blob для всех шести.
- `bash scripts/high-fidelity/asset.sh review/HF-00/inventory/<name>.glb` — запущено отдельно для каждого GLB (CLI `@gltf-transform/cli@4.5.0`, offline): все 6 exit 0, `No errors found` для каждого; предупреждения зафиксированы выше.
- `python3` однократный GLB JSON/accessor агрегатор — exit 0; посчитал meshes, primitives, position vertex sums, triangles, nodes, materials, images и animations; таблица метрик выше.
- `rg` по baseline `src/widgets/ocean-experience`, SPEC, ACCEPTANCE, CINEMATIC_SCRIPT, реестрам — использован для карты компонентов, потребителей и сонарного соответствия.

Доказательства: [первичный сводный inspect/validate лог](../../review/HF-00/inventory/glb-validation.txt), [логи отдельных команд с exit status](../../review/HF-00/inventory/), точные baseline бинарники — [inventory directory](../../review/HF-00/inventory/). Эти GLB бинарники — рабочие артефакты анализа, не альтернативные исходники. Координатор сообщает, что gate/build/E2E прошёл 14/14 в `review/HF-00/gate/initial.log`; это отдельное evidence координатора, не запуск исполнителя инвентаря.

**Ограничения:** исполнителем не выполнялись gate/build/E2E, визуальные кадры, браузерная проверка маркеров/клипов, измерения сетевого decode/warmup, анализ GPU geometry draw calls или прослушивание/просмотр A/V. Gate/build/E2E 14/14 предоставлены координатором как отдельное evidence. Остальные пункты остаются за HF-00-002 и ведущим. Не делать вывод о PASS фазы по этому отчёту.

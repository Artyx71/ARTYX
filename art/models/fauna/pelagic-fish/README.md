# Сельдь и сайка · Blender LOD

Оригинальная геометрия ARTYX; вход `90691c71072fa127a73951dcfec036729e661fa0`, техническая база `5469860`. Источник параметрических средних/дальних форм — `fishGeometry` проекта. Исходный GLB для нейтрального сравнения — собственный архив `review/HF-04/benthos-krill/archive-final/`.

Редактируемый исходник — `build.py`, фиксированные входы в `inputs/`, seed 2049 служит идентификатором; случайных выборок нет. Генератор не использует subdivision или decimate для достижения числа полигонов. Дополнительная геометрия LOD0 отведена анатомическим сечениям корпуса и хвостового стебля, выпуклой роговице/радужке, жаберной крышке с задней кромкой, губам, объёмным лучевым мембранам плавников и боковой сенсорной дорожке. Сайка имеет три спинных и два анальных плавника; сельдь — один спинной и один анальный. Парные брюшные сайки находятся у горла. Детали используют тот же координатный ход хвоста, отдельных bones/skin/morph/clips нет.

## Восстановление

Из корня репозитория с Blender 4.5.3 LTS, без изменений public/runtime:

```sh
node --experimental-strip-types art/models/fauna/pelagic-fish/capture-inputs.mjs
TMPDIR=/home/artyx/.cache/artyx-hf-work ~/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender --factory-startup -b -t 4 --python-exit-code 1 -P art/models/fauna/pelagic-fish/build.py -- --out art/models/fauna/pelagic-fish/staging --evidence review/HF-04/quality-fish --render
```

Первую команду следует запускать только на указанном входном SHA: она обновляет канонические JSON из живого `fish.ts`. Для восстановления уже записанного ассета достаточно зафиксированных `inputs/` и второй команды. Для проверки используется Python из той же поставки Blender (включает NumPy 1.26.4):

```sh
~/.local/share/artyx-tools/blender-4.5.3-linux-x64/4.5/python/bin/python3.11 art/models/fauna/pelagic-fish/verify.py --staging art/models/fauna/pelagic-fish/staging --evidence review/HF-04/quality-fish --repeat review/HF-04/quality-fish/repeat
```

`--render` создаёт нейтральные ортографические пары side / three-quarter / head: Cycles CPU, 64 samples, 4 потока, 900×600, Standard, без тумана, denoise, compositor и экспозиционной коррекции. Свет, камера и масштаб одинаковы внутри пары. Все LOD и база доступны в `review/HF-04/quality-fish/pelagic-fish.blend`. Для первоначального осмотра скрой другой вид в Outliner: оба вида сохранены на общем origin.

## Контракт runtime

- Plain GLB, один node/mesh/primitive/material на вариант, root identity; единица = метр, голова −X, Y-up. Blender координаты `(x,-z,y)` экспортируются обратно в исходные Three.js `(x,y,z)`; transforms не требуется применять во время импорта.
- Bounds LOD0 ровно соответствуют исходному LOD1 того же вида, нормализация записана в mesh coordinates. LOD1/2 сохраняют исходные позиции и индексы. Проверка bounds/transform входит в `verify.py`.
- `POSITION`, `NORMAL`, `TEXCOORD_0`, `COLOR_0`, `_SCALEMASK`. Последний — FLOAT/SCALAR, исходно Blender POINT/FLOAT. GLTFLoader передаёт пользовательский атрибут как `_scalemask`; ведущему нужно переименовать его в `scaleMask`. Значения 1 для кожи сельди, 2 для кожи сайки, 0 для глаз, плавников, жаберной крышки и губ. Это локальные семантические веса материала, не веса skin.
- Волна `fishMaterial` по `position.x` применяется ведущим к импортированному материалу, сохраняющему PBR-карты. Модель пригодна для InstancedMesh. Случайный seed, число экземпляров и маршруты не содержатся в ассете.
- LOD0 opaque + DoubleSide, 512² атлас basecolor/normal/ORM. Linear vertex color умножается на basecolor sRGB, normal/ORM Non-Color. ORM: R=1, G=roughness, B=metalness. Кожа сельди metalness .19, roughness ~.36; сайки .035/~.58; глаза roughness .17. Рельеф чешуи аналитически записан в UV-карты, геометрия плавников и головы остаётся физической. Внешние изображения и imagegen не использованы.
- LOD1/2 не содержат текстур, сохраняют vertex colors и FLOAT mask; для них допустим существующий процедурный материал. Их UV0 детерминированы цилиндрической развёрткой корпуса и отдельной областью для деталей. Material alpha opaque в архиве; существующий прозрачный процедурный material выбирает runtime.
- Plain — интеграционный вариант. Экспериментальные Meshopt лежат только в evidence: поддержка decoder/offline и его регистрация в runtime этим заданием не включены. Meshopt quantization добавляет узлу scale/translation; для position.x-волны такую матрицу потребуется сначала запечь в вершины. Plain root identity этого шага не требует.

## Происхождение и лицензия

Собственные исходники, модели, цвета и текстуры ARTYX; локальная процедурная генерация Codex по поручению владельца проекта. Сторонние модели, карты, шрифты и анимационные клипы не заимствованы. Правила распространения — те же, что у исходного проекта ARTYX; дополнительных внешних ограничений и обязательных атрибуций для этих сгенерированных артефактов нет. Научные фотографии ниже использованы только для наблюдения пропорций и в GLB/текстуры не включены; права на них остаются у авторов.

Опора анатомии: [MarLIN Clupea harengus, David Fenwick](https://www.marlin.ac.uk/species/detail/45), [Institute of Marine Research Polar cod](https://www.hi.no/en/hi/temasider/species/polar-cod), [NOAA Species Identification Manual](https://s3.amazonaws.com/media.fisheries.noaa.gov/2024-11/species-idguide_2024.pdf), дата обращения 2026-11-29. Наблюдения и исходные сравнения зафиксированы в `review/HF-04/fish-jelly/attempt-1/REPORT.md`. Исходный сценовый масштаб сельди и сайки сохраняется по контракту.

## Перенос staging после интеграции

Генератор принимает любой `--out`; GLB self-contained, их байты при переносе не меняются. Для чистоты Git ведущий может выполнить:

```sh
mv art/models/fauna/pelagic-fish/staging review/HF-04/quality-fish/staging
```

После этого в командах выше заменить `--out art/models/fauna/pelagic-fish/staging` и `--staging art/models/fauna/pelagic-fish/staging` на `review/HF-04/quality-fish/staging`. Записанные commands.json/semantic-report сохраняют исторические пути фактического прогона; перемещение не меняет SHA. Канонический Blender source содержит packed maps, renderer не требует старого пути. Для повторной генерации изображений из вновь сгенерированного `.blend` достаточно передать его через `render_resume.py --source ... --evidence ...`.

## Дополнительная детализация

Голова и хвостовой стебель получили отдельные анатомические сечения. В глазе есть объём века и переход к роговице. У жаберной крышки выражен задний скос, под крышкой построены ветви мягкой перепонки и рядом с глазом два носовых отверстия с вогнутым центром. Лучи плавников раздваиваются к краю. Мягкая перепонка сужается по мере удаления от основания и имеет собственный выгиб. Корпус, ось гребка, общий габарит и архивные LOD 1/2 сохранены.

Для сравнения новой геометрии с рабочим LOD 0 из `5d2e31f` передай в `build.py --compare-from` каталог `review/HF-04/quality-fish/staging` с прежними plain GLB. После `verify.py` вызови `node art/models/fauna/pelagic-fish/pack-lod0.mjs <node_modules GLTF-Transform CLI 4.5.0> <каталог доказательств>`. Runtime GLB в подкаталоге `runtime/` используют Meshopt и WebP с проверенным побайтным равенством декодированных текстур. `render_resume.py --tail-time` снимает обе модели в одинаковой фазе гребка.

## Обновление после выпуска

Сельдь использует 25 880 треугольников, сайка 32 676. Дополнительная сетка формирует перекрывающиеся края чешуй и раздвоенные лучи плавников. Каждая модель сохраняет один меш, один материал, габарит и ведущую ось −X. За нейтральную базу используй `review/HF-04/quality-fish/staging`, выход и доказательства сохраняй в `review/FAUNA-V2/fish-tuned`. Для статических кадров нового силуэта вызывай `render_resume.py` без `--tail-time`.

Шейдер гребка отдельно поворачивает сечение и его нормаль вдоль оси изгиба. Для двух видов заданы разные частоты и начальные точки изгиба. Ссылки на наблюдения собраны в [описании движений](../../../../docs/high-fidelity/FAUNA_MOTION.md).

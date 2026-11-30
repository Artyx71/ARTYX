# Источники и проверка 3D-ассетов WS-02

Все полученные файлы лежат локально в `review/WS-02/assets/source/`. Реестр [SOURCES.json](../../art/weight-of-silence/SOURCES.json) хранит URL оригинала, авторов, лицензию, размер, SHA-256 каждого файла, состав скачанных glTF и импортированные параметры. Рантайм-пути назначаются при интеграции WS-03–05. Статусы соответствуют [MASTER_SPEC §06](MASTER_SPEC.md).

## Полученные внешние наборы

| ID | Автор и лицензия | Проверенный объём файлов | Фактический импорт Blender |
|---|---|---:|---|
| `blender-human-base-meshes-v1.4.1` | Dan Ulrich для Body Male — Realistic, Paul Kotelevets и Julien Kaspar для Primitive, Julien Kaspar для Stylized. CC0 1.0 | 50 643 039 байт в ZIP | Реалистичная основа с multires 1 и глазами содержит 86 856 треугольников. Primitive при текущих subdiv содержит 143 616. Stylized содержит 28 200. |
| `wooden_table_02` | Serhii Khromov, CC0 1.0 | 485 316 байт glTF, BIN и трёх карт 1K | 196 треугольников, габариты Blender XYZ 1,134 × 0,706 × 0,800 м |
| `painted_wooden_chair_01` | Kuutti Siitonen, CC0 1.0 | 492 550 байт glTF, BIN и трёх карт 1K | 724 треугольника, 0,432 × 0,540 × 0,956 м |
| `desk_lamp_arm_01` | Kuutti Siitonen — моделирование и текстуры, Yann Kervran — риг. CC0 1.0 | 2 875 984 байта glTF, BIN и трёх карт 1K | 24 102 треугольника, 0,202 × 0,614 × 0,893 м |
| `boulder_01` | Rico Cilliers, CC0 1.0 | 5 771 986 байт glTF, BIN и трёх карт 1K | 66 122 треугольника, 1,272 × 1,830 × 1,004 м |
| `rock_surface` | Amal Kumar, CC0 1.0 | 10 903 129 байт в трёх JPG 2K | Diffuse, Normal GL и Roughness. Материал подготовлен как вход скульпта и bake. |

Реестр использует фактическую геометрию загруженного glTF. Числа публичной карточки и габариты художественного масштаба могут отличаться от этих измерений. Полный состав материалов, UV, разрешений изображений и трансформов находится в `review/WS-02/assets/studio/source-inspection.json`.

Оригиналы Poly Haven получены через `api.polyhaven.com/files/{id}` с проверкой опубликованных MD5. SHA-256 пересчитаны локально. Политика Poly Haven разрешает коммерческое применение, изменение и распространение файлов, а FAQ отдельно подтверждает совместимость процесса с AI-инструментами. Авторы сохранены в реестре. [Лицензия](https://polyhaven.com/license) · [FAQ](https://docs.polyhaven.com/en/faq)

Blender bundle получен с официального download.blender.org. ZIP проверен на абсолютные пути, `..`, обратные разделители и символьные ссылки. Внутренний README называет предоставленные ассеты CC0, а metadata выбранной коллекции Body Male — Realistic отдельно задаёт автора Dan Ulrich и CC0. В bundle есть текст `License` от Rain Rig с CC BY 4.0. Для работы выбрана самостоятельная реалистичная коллекция Dan Ulrich с явным CC0, риг Rain не используется. Полные внутренние README и metadata сохранены в `bundle-inventory.json` и `bundle-collections.json`. [Официальная карточка](https://www.blender.org/download/demo-files/#assets) · [Оригинальный архив](https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip)

SHA-256 архива Blender `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515`.

## Авторские исходники

| ID | Состав исходника | Фактические параметры |
|---|---|---|
| `guardian-option-a/b/c` | Статическая авторская посадка из CC0 Dan Ulrich. Blender, GLB и одинаковые студийные камеры | 35 м высоты, 84 680 треугольников тела без отдельно добавляемых глаз, по 3 139 048 байт исходного GLB |
| `original-laptop` | Алюминиевый корпус, отдельные keycaps, решётки, порты, шарниры, опоры, `DisplaySurface`, `ScreenCenter`, `HingeCenter` | 24 430 треугольников, 1 693 708 байт GLB. Ширина 0,348 м. Дисплей 0,32 × 0,18 м с UV. |
| `original-colonial-form` | 13 последовательных органических оболочек и приглушённых внутренних объёмов, созданных математически | 9 152 треугольника, 313 496 байт GLB. Габариты 0,518 × 2,740 × 0,470 м в Blender XYZ. |

Собственные геометрия и код используют действующие условия исходного проекта ARTYX. Дополнительные внешние логотипы, Apple UI, шрифты или звуки в этих файлах отсутствуют. У ноутбука собственные материалы. Раскладка и надписи на клавишах уточняются в WS-05. Плоскость дисплея остаётся отдельной для привязки текущего ARTYX OS. Колониальная форма — авторская художественная геометрия, для которой scientific scan остаётся референсом.

Пять GLB прошли glTF Transform 4.5.0 `validate` без ошибок и предупреждений. Информационные сообщения относятся к неиспользуемым UV без карт материала и к сохранённым пустым узлам-маркерам ноутбука. В исходнике 134 меша. Нижний ряд переработан после ревью, пересечений между 62 клавишами по габаритам нет. При подготовке поставки объединить статические части по материалу, сохранив экран и маркеры. [Студийная подборка](../../review/WS-02/assets/sources-comparison.jpg) · [Просвет клавиш](../../review/WS-02/assets/keyboard-clearance.json) · [Валидация](../../review/WS-02/assets/validation/)

## Недоступные кандидатные файлы

Публичный `https://api.sketchfab.com/v3/models/{uid}` вернул HTTP 200 и CC Attribution с URL CC BY 4.0 для GU-01, MB-03 и BI-01. Официальный `/download` вернул HTTP 401 с требованием credentials. Сохранены metadata, точные UID и ответы в `review/WS-02/assets/sketchfab/`. Применённые альтернативы указаны в [каталоге](ASSET_CATALOGUE.md).

## Воспроизведение

Запуски из корня рабочего дерева. Переменная `BLENDER` указывает на проверенный Blender 4.5.3 LTS. Скачанные blend открываются с отключённым auto-run Python.

```sh
python3 scripts/weight-of-silence/fetch-assets.py review/WS-02/assets/source --human-bundle --stone-texture
"$BLENDER" -b -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/review-sources.py -- review/WS-02/assets/source review/WS-02/assets/studio
"$BLENDER" -b -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/guardian-source-options.py -- review/WS-02/assets/source review/WS-02/assets/guardian-options
"$BLENDER" -b -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/build-original-sources.py -- review/WS-02/assets/original
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- \
  gltf-transform validate review/WS-02/assets/original/original-laptop.glb
```

Cycles CPU, три потока, студийные кадры 640² для доноров и поз, 800×640 для авторских предметов, 12–16 samples, AgX. Фактические пути и сообщения Blender записаны в локальных логах. Браузерная постановка, затраты GPU и максимальная рабочая геометрия проверяются при интеграции соответствующих фаз.

Повторная генерация трёх поз дала побайтно одинаковые GLB. Для ноутбука и колониальной формы Blender изменил порядок/представление данных экспорта. Их узлы и материалы совпали точно, а треугольники по мировым позициям совпали с точностью 10⁻⁶ м. Контрольные суммы обоих запусков и результат семантического сравнения сохранены в `review/WS-02/assets/reproducibility.json`. Для последующего runtime фиксируется SHA-256 конкретного принимаемого экспорта.

## Разворот тетради и сквозной знак

Авторская текстура 1600×1080 и знак SVG получены из исходников ARTYX. Параметры четырёх волн и RGB-наборы графика извлекаются из действующего GLSL. Для отрисовки использован Caveat Regular под SIL OFL 1.1. Для поставки используется растровый результат. Два запуска дают одинаковый SHA-256. Манифест, хэш и кадр проверки находятся в `review/WS-02/notebook/`. Включение разворота и проверка читаемости относятся к V12. [Рецепт и происхождение шрифта](../../art/weight-of-silence/workspace-notebook/README.md)

Тот же оригинальный знак используется как аватар локальной карточки Artyx71. SHA-256 SVG `83b4e9caf20ddd787f11b1bba551cc14e44277e6b19313b07572a1cb8ebdc9d1`. Публичные сведения карточки поступают из снимка GitHub API. [Знак ARTYX](../../public/textures/weight-of-silence/mark.svg) · [Снимок](../../src/widgets/artyx-os/data/github.json)

## Поставка спуска и Стража

Шесть размещений естественного рельефа используют уже проверенные каменные сканы Asset Redesign. Исходная геометрия, карты и лицензионные сведения остаются общими. [Рецепт размещения](../../art/weight-of-silence/descent/README.md) · [Реестр Asset Redesign](../asset-redesign/ASSET_SOURCES.md)

Шесть монолитов смоделированы для маршрута. Их карты получены из Rock Surface Amal Kumar, Poly Haven, CC0 1.0. В GLB 2 216 треугольников, три карты PBR 1024² и 926 744 байта. SHA-256 `0ac5dbeff3b6bc6539593556e01e5a6c5ca5764a346d069f523bb10cf95bc44f`. [Рецепт и происхождение карт](../../art/weight-of-silence/monoliths/README.md)

Страж использует переработанную анатомическую базу Dan Ulrich из Blender Human Base Meshes, геометрию Boulder 01 Rico Cilliers и карты Rock Surface Amal Kumar. Все три донора выпущены по CC0 1.0. Кандидат R3 содержит 185 000 треугольников и 3 244 760 байт. SHA-256 `1095054b33426ece20ed141aef771c10ad46b2720f594bda2f25f3be630a38c1`. Пространственно запечённый базовый цвет R3 устраняет незаполненные участки атласа. Геометрия, карта шероховатости и нормали сохраняются от R2. [Источники и первая итерация](../../art/weight-of-silence/guardian/README.md) · [Сравнение карт](../../review/WS-03/guardian/material-audit/77-comparison.jpg)

## Островок и рабочее место

Каменный островок основан на Boulder 01 Rico Cilliers. Верх использует Rock Surface Amal Kumar с проекцией цвета и нормалей в метрах. Оба источника Poly Haven выпущены по CC0 1.0. Поверхность подготовлена под реальные опоры мебели на 0,852 м выше второй ватерлинии. В рабочем GLB 14 000 треугольников и 1 873 628 байт. SHA-256 `38e9758f2b456290ef85d97e83f7c9c64dc27dd3240a69c68d20e589acacdfa7`. Трассировка 180 лучей по декодированной геометрии подтвердила зазоры от −0,12 до 6,63 мм. [Скрипт подготовки](../../art/weight-of-silence/workspace/island.py) · [Замеры опор](../../review/WS-05/island/plateau-r2/packed-contact.json)

Рабочее место объединяет модели Poly Haven с CC0 1.0 и собственные предметы ARTYX. В браузерной геометрии используется разворот с более крупными записями из тех же функций `swell` и `cinemaLightExtinction`, графиками и знаком ARTYX. Дисплей сохранён отдельным quad с теми же углами и UV. В GLB 53 260 треугольников и 2 875 180 байт. SHA-256 `dde0d8cb9111ba9aab25084f381b48189f9e0297cd3260c010a06952bb1a0d61`. [Рецепт, права и положение дисплея](../../art/weight-of-silence/workspace/README.md) · [Новое издание разворота](../../review/WS-05/workspace/notebook-scene/notebook-manifest.json)

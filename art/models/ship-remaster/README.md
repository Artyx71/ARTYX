# Экстерьер судна HF-05

Канонический исходник задаётся `build_exterior.py` и существующей редактируемой сборкой `art/models/research-vessel.blend`. Координаты генератора совпадают с исходным судном, метры, Y вверх до Blender-преобразования. Параметр seed 5029 фиксирует версию детерминированной геометрии. Случайных выборок нет.

LOD 0 добавляет выпуклость и локальное смятие листов борта, зазоры панелей и рельеф сварных валиков. Башмаки леерных стоек, косынки фермы, фланцы, штоки и крепление гидравлики к стреле, гофра шлангов, окантовка иллюминаторов, рёбра лючин и ступени имеют физический объём. Болты включают шайбу, фасонную головку и хвост. Крепёж, кольца и короткие сварные валики разделяют геометрию внутри `EXT_mesh_gpu_instancing`. Плоские листы используют сетку по форме смятия. Все новые формы остаются в прежнем габарите судна.

| Вариант | Треугольники одного экземпляра судна | Уникальные GLB примитивы | Runtime GLB, байт | gzip, байт |
| --- | ---: | ---: | ---: | ---: |
| LOD 0 | 438088 | 46 | 1543292 | 700241 |
| LOD 1 | 143240 | 46 | 1256828 | 583959 |
| LOD 2 | 34242 | 43 | 552676 | 318083 |

Треугольники учитывают все GPU-экземпляры. Исходная Blender-статистика включает также вырожденные треугольники, которые экспортёр убирает после сваривания общих вершин. Число загружаемых вершин, семейства повторов и расширенные вершины доступны в `runtime-report.json` и `semantic-report.json` рядом с артефактами. Рабочая сцена применяет LOD 0 на любой дистанции.

Материалы и карты наследуются от исходного судна. Девять общих JPEG используют те же внешние URI и SHA-256, стекло встроено. UV удаляются только у материалов без текстур. Meshopt medium использует 15 бит позиции и 12 бит нормали. Повторное декодирование показало максимальное расстояние от авторских мировых точек 0,913 мм для LOD 0/1 и 0,854 мм для LOD 2. Сопоставлены все точки расширенных экземпляров, маркеры и каналы анимации. Два десятисекундных клипа крюка и буя совпадают с базой побайтно по float-массивам.

Инстансинг материалов поддержан в `Wreck.projectWaterLight` коммитом `42ca363`. Мировая точка вычисляется с учётом `instanceMatrix` до трансформации корпуса.

Воспроизведение из корня проекта использует Blender 4.5.3 LTS.

```sh
blender_path="$HOME/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender"
reference_commit=05301260059b72cd54a30aae7b58895d4b7a97c6
reference_dir=review/HF-05/baseline/frozen-0530126
mkdir -p "$reference_dir/models"
git show "$reference_commit:public/models/wreck-exterior.glb" > "$reference_dir/models/wreck-exterior.glb"
git archive "$reference_commit" public/textures/wreck | tar -xf - --strip-components=1 -C "$reference_dir"

if [ ! -f art/models/research-vessel.blend ]; then
  baseline_tree=$(mktemp -d)
  git archive "$reference_commit" art/models | tar -xf - -C "$baseline_tree"
  mkdir -p "$baseline_tree/public/models"
  "$blender_path" -b -t 3 --python-exit-code 23 -P "$baseline_tree/art/models/build_wreck.py"
  cp "$baseline_tree/art/models/research-vessel.blend" art/models/research-vessel.blend
fi
```

Исходный генератор пишет оба GLB в изолированный каталог. В проект копируется только редактируемый Blender-источник. Для подготовки карт требуется Pillow. При проверке изолированной сборки совпали координаты, топология, UV, слоты и трансформы 19 групп, а также содержимое 16 встроенных карт. Дальнейшие команды читают исходник и пишут результаты в `review/`.

```sh
for lod in lod0 lod1 lod2; do
  "$blender_path" -b -t 3 --python-exit-code 23 --python art/models/ship-remaster/build_exterior.py -- --lod "$lod" --output review/HF-05/exterior/revision3/staging
done
node art/models/ship-remaster/pack_exterior.mjs /path/to/gltf-transform-4.5.0/node_modules review/HF-05/exterior/revision3
node art/models/ship-remaster/verify_exterior.mjs /path/to/gltf-transform-4.5.0/node_modules review/HF-05/exterior/revision3 "$reference_dir/models/wreck-exterior.glb"
"$blender_path" -b -t 3 --python-exit-code 23 --python art/models/ship-remaster/render_exterior.py -- --shot hydraulics --variant before --model review/HF-05/exterior/revision3/staging/exterior-lod0.blend --output review/HF-05/exterior/revision3/studio-final
"$blender_path" -b -t 3 --python-exit-code 23 --python art/models/ship-remaster/render_exterior.py -- --shot hydraulics --variant after --model review/HF-05/exterior/revision3/staging/exterior-lod0.blend --output review/HF-05/exterior/revision3/studio-final
```

`--output` у генератора задаёт staging. Рендер принимает `--model`, `--variant`, `--shot` и собственный `--output`. Пары используют одинаковые камеру и масштаб, Cycles CPU, 48 samples, нейтральные площадьные источники и серый world без тумана и композитинга. Denoising, compositor и sequencer отключены. Крупности служат проверкой конструкции. Браузерный свет, видимую плотность и performance проверяет ведущий на принимаемом SHA.

Редактируемые `.blend` сохраняются в `review/HF-05/exterior/revision3/staging`, логи сборки и рендера расположены в `review/HF-05/exterior/revision3` и соседних журналах с префиксом `revision3-`. Они восстанавливаются из скрипта, исходного blend и существующих упакованных текстур. Коммит бинарных доказательств не требуется.

Финальный кандидат расположен в `review/HF-05/exterior/revision3/`. Пары в `studio-final` сняты без денойзера и композитинга. Старые изображения `studio` относятся к промежуточному просмотру. Продольная планка проходит поверх рельефных листов. Её перенос затронул 720 вершин исходной группы Deck equipment. Штоки с обеих сторон соединяются с трубой стрелы через проушины с втулками, поперечные пальцы и вилки. В механизме использованы физические отверстия, шайбы и гайки. Настил люка сохраняет свободный коридор между короткими противоскользящими накладками.

Верификатор требует явный третий аргумент с исходным GLB до HF-05 и проверяет его 55 872 треугольника. Он записывает хэш базы в каждый отчёт. После интеграции кандидата в public используй GLB и карты из `0530126`, подготовленные выше.

Свободное центральное сечение люка дополнительно проверяется командой `blender -b --python-exit-code 23 --python art/models/ship-remaster/verify_passage.py -- --directory review/HF-05/exterior/revision3`. Она сопоставляет реальные грани с объёмом внутри исходного открытого прохода.

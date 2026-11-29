# HF-05-002 · коридор, приборы и рубка

Runtime `3a7f89384a3a12d06ac1d1f84da666122d8fd9af` и Blender pipeline `1ee5732e7c05ac5c26b21959eed4d0ce14863b8e`. Исполняемые входы `src/`, `public/` и npm dependency files совпадают на обоих SHA. Production Build ID `dnAKGtiuyPysGA3GUsPwo`, fixture `jEH5MJm7Tueq77WEeU1nW`, Node 22.21.1. [Привязка сборок](../../review/HF-05/interior/integrated/gate/manifest.txt) · [Воспроизведение Blender](../../art/models/ship-interior/README.md)

| Модель | Треугольники с инстансами | Байты GLB | Байты gzip |
| --- | ---: | ---: | ---: |
| Исходный интерьер | 17 331 | 589 112 | 359 852 |
| HF-05 LOD 0 | 286 963 | 1 045 232 | 481 009 |
| Отдельный LOD 1 | 84 587 | 815 452 | 421 227 |
| Отдельный LOD 2 | 19 275 | 615 928 | 368 593 |

LOD 0 использует 95,7% цели. Отдельные профили рам, опоры проводки, ободки шкал, корпуса разъёмов, ламели вентиляции и обшивка CRT имеют реальный объём. LOD 2 сохраняет исходную геометрию 17 331 треугольника для стабильного прохода, экрана и анимаций. Новые детали LOD 2 составляют 1 944 треугольника. [Геометрия, размер и SHA](../../review/HF-05/interior/runtime-report.json) · [Коридор](../../review/HF-05/interior/studio/comparison-corridor.jpg) · [Приборы](../../review/HF-05/interior/studio/comparison-console.jpg) · [CRT](../../review/HF-05/interior/studio/comparison-crt.jpg)

Сетка, матрица, UV, материал и изображения исходного выпуклого стекла CRT совпали. Три клипа `Gauge 1 drift`, `Gauge 2 drift` и `Gauge 3 drift` сохраняют оси, данные стрелок и по 241 ключу. В W/P совпали границы проекции стекла, CSS-проекция, камера и рамка контактного интерфейса. В 1 564 точках маршрута совпали 28 ближайших поверхностей, минимальное расстояние 0,279724 м. Отсечение на внешней ветке сохраняет нулевую отрисовку интерьера. [Контракты](../../review/HF-05/interior/semantic-report.json) · [Клиренс](../../review/HF-05/interior/clearance-report.json) · [Проекция и число отрисованных треугольников](../../review/HF-05/interior/integrated/interior-comparison.json)

При включённой рубке используется полный LOD 0. На терминале в главный проход отправляются 286 427 треугольников интерьера в W и 260 270 в P. Разницу в количестве отправленных примитивов дают границы кадра. Оба production и fixture GLB совпали с файлами точного SHA по HTTP. `npm run build` выполнился для обеих сборок, `npm run check` прошёл 11/11, `npm run test:e2e` — 14/14. [Кадры W](../../review/HF-05/interior/integrated/wide-interior-comparison.jpg) · [Кадры P](../../review/HF-05/interior/integrated/tall-interior-comparison.jpg) · [Тесты](../../review/HF-05/interior/integrated/gate/e2e.log)

# HF-05-002 · коридор, приборы и рубка

Runtime `277d9bd0d1463b78c68ef28ccc2acb7da09763e9` и Blender pipeline `a5bc3d9c35c211f3af4613e7c3e1ab96bb549807`. Исполняемые входы `src/`, `public/` и npm dependency files совпадают на обоих SHA. Production Build ID `I6j7nE9YOrz_x9x8fNMHg`, fixture `rIoks8oQpOBtos1wSGuKE`, Node 22.21.1. [Привязка сборок](../../review/HF-05/interior/revision2/integrated/gate/manifest.txt) · [Воспроизведение Blender](../../art/models/ship-interior/README.md)

| Модель | Треугольники с инстансами | Байты GLB | Байты gzip |
| --- | ---: | ---: | ---: |
| Исходный интерьер | 17 331 | 589 112 | 359 852 |
| HF-05 LOD 0 | 288 563 | 1 064 364 | 487 295 |
| Отдельный LOD 1 | 84 651 | 824 176 | 425 032 |
| Отдельный LOD 2 | 18 859 | 620 576 | 370 812 |

LOD 0 использует 96,2% цели. Отдельные профили рам, опоры проводки, ободки шкал, корпуса разъёмов, ламели вентиляции и обшивка CRT имеют реальный объём. У нового обода штурвала гладкое замкнутое сечение 96×12. Он сохраняет центр, радиусы и посадку спиц. В старой сетке удалены 704 треугольника обода. Архивный LOD 2 с ориентиром 15 000 сохраняет исходную геометрию прохода, экрана и приборов. В нём 1 944 треугольника новых креплений и упрощённый обод из 288 треугольников. [Геометрия, размер и SHA](../../review/HF-05/interior/revision2/runtime-report.json) · [Коридор](../../review/HF-05/interior/revision2/studio/comparison-corridor.jpg) · [Приборы](../../review/HF-05/interior/revision2/studio/comparison-console.jpg) · [CRT](../../review/HF-05/interior/revision2/studio/comparison-crt.jpg)

Сетка, матрица, UV, материал и изображения исходного выпуклого стекла CRT совпали. Три клипа `Gauge 1 drift`, `Gauge 2 drift` и `Gauge 3 drift` сохраняют оси, данные стрелок и по 241 ключу. В W/P совпали границы проекции стекла, CSS-проекция, камера и рамка контактного интерфейса. В 1 564 точках маршрута совпали 28 ближайших поверхностей, минимальное расстояние 0,279724 м. Отсечение на внешней ветке сохраняет нулевую отрисовку интерьера. [Контракты](../../review/HF-05/interior/revision2/semantic-report.json) · [Клиренс](../../review/HF-05/interior/revision2/clearance-report.json) · [Проекция и число отрисованных треугольников](../../review/HF-05/interior/revision2/integrated/interior-comparison.json)

При включённой рубке используется полный LOD 0. На терминале в главный проход отправляются 288 027 треугольников интерьера в W и 259 566 в P. Разницу в количестве отправленных примитивов дают границы кадра. Оба production и fixture GLB совпали с файлами точного SHA по HTTP. `npm run build` выполнился для обеих сборок, `npm run check` прошёл 11/11, `npm run test:e2e` — 14/14. [Кадры W](../../review/HF-05/interior/revision2/integrated/wide-interior-comparison.jpg) · [Кадры P](../../review/HF-05/interior/revision2/integrated/tall-interior-comparison.jpg) · [Тесты](../../review/HF-05/interior/revision2/integrated/gate/e2e.log)

Независимый reviewer принял HF-05-002 на `277d9bd`. Парные крупности подтвердили плавный контур и блик штурвала. Повторный экспорт сырого LOD 0 и Meshopt совпал по SHA-256. [Независимое заключение](../../review/HF-05/interior/revision2/independent.md) · [Крупность обода](../../review/HF-05/interior/revision2/independent-rim.jpg) · [Студийный манифест](../../review/HF-05/interior/revision2/studio-manifest.json) · [Повтор](../../review/HF-05/interior/revision2/reproducibility.json)

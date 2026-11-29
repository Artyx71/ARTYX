# HF-05-001 · корпус и палубное оборудование

Кандидат `83c362a60b6912a709319d555e5b53324b65a39a` собран на Node 22.21.1. Production Build ID `vmYQVPcxJjGY909t6PT8_`, fixture `9Y9x16t4BhAFlUXTefCw6`. Исходная версия судна взята из `05301260059b72cd54a30aae7b58895d4b7a97c6`. [Привязка сборок](../../review/HF-05/exterior/attachment-final/gate/manifest.txt)

| Модель | Треугольники с инстансами | Примитивы | Байты GLB | Байты gzip |
| --- | ---: | ---: | ---: | ---: |
| Исходный экстерьер | 55 872 | 25 | 1 422 160 | 770 745 |
| HF-05 LOD 0 | 438 088 | 46 | 1 543 292 | 700 241 |
| Отдельный LOD 1 | 143 240 | 46 | 1 256 828 | 583 959 |
| Отдельный LOD 2 | 34 242 | 43 | 552 676 | 318 083 |

LOD 0 использует 87,6% цели. Дополнительная геометрия формирует выпуклые листы обшивки, сварные швы, опоры лееров, крепёж люка и конструкцию гидравлики. Две вилки со сквозными пальцами соединяют штоки с трубой стрелы. Продольная планка борта остаётся непрерывной, настил люка сохраняет свободное сечение. LOD 2 с габаритами исходного судна сохраняет также физические отверстия, втулки и вилки. Новое крепление занимает 1 848 треугольников в LOD 2. [Авторский исходник](../../art/models/ship-remaster/README.md) · [Общий вид](../../review/HF-05/exterior/revision3/studio-final/comparison-overall.jpg) · [Обшивка](../../review/HF-05/exterior/revision3/studio-final/comparison-hull.jpg) · [Люк](../../review/HF-05/exterior/revision3/studio-final/comparison-hatch.jpg) · [Гидравлика](../../review/HF-05/exterior/revision3/studio-final/comparison-hydraulics.jpg)

В W/P сопоставлены подход к судну, люк и кормовая ветка. В шести кадрах совпали мировая позиция камеры, поза маршрута, буфер и маркер входа. На всех дистанциях активен полный LOD 0. Прямой счёт треугольников корпуса в главном проходе W составил 438 120, 437 644 и 438 120. В P подано 437 680, 381 888 и 434 080 треугольников, на люке часть примитивов отсекается за границей кадра. [W](../../review/HF-05/exterior/attachment-final/wide-browser-comparison.jpg) · [P](../../review/HF-05/exterior/attachment-final/tall-browser-comparison.jpg) · [Счётчики](../../review/HF-05/exterior/attachment-final/browser-comparison.json)

Два клипа крюка и буя совпали по pivot, каналам и ключам. Четыре маркера совпали по мировым трансформам, содержимое девяти общих внешних карт и встроенного стекла сохранено. Погрешность Meshopt до 0,914 мм. Проверены 1 564 точки камеры W/P, поверхности экстерьера отсутствуют в радиусе 0,36 м. Повторный экспорт LOD 0 и Meshopt дал одинаковые SHA-256. Восстановление базового Blender-файла из Git подтверждено для 19 групп и 16 карт. [Контракты](../../review/HF-05/exterior/revision3/semantic-report.json) · [Проход](../../review/HF-05/exterior/revision3/camera-clearance.json) · [Повтор экспорта](../../review/HF-05/exterior/revision3/reproducibility.json) · [Восстановление](../../review/HF-05/baseline/frozen-0530126/source-comparison.json)

`npm run build` выполнен для production и fixture. `npm run check` прошёл 11/11, `npm run test:e2e` прошёл 14/14. Сценарии включают обе ветки без сети, возврат от разлома к люку, оба всплытия, проекцию CRT и переходы между главами. [Тесты](../../review/HF-05/exterior/attachment-final/gate/e2e.log) · [Файлы и хеши LOD](../../review/HF-05/exterior/revision3/runtime-report.json) · [Независимая проверка](../../review/HF-05/exterior/revision3/independent.md)

В production сняты два непрерывных прохода с обоими всплытиями. В W записано 3 627 событий захвата, в P — 3 781. На отрезке от первого появления корпуса до рубки максимальный интервал захвата составил 50 мс в W и 33 мс в P. От кормы до разлома — 33 и 17 мс. Маркеры 49 и 115 м и два возврата на поверхность подтверждены журналами. [Видео W](../../review/HF-05/exterior/attachment-final/voyage/wide/voyage.mp4) · [Видео P](../../review/HF-05/exterior/attachment-final/voyage/tall/voyage.mp4)

Предварительный профиль ревизии 2 выполнен на батарее, исторический профиль HF-04 снят от сети. Для сравнения корпуса выполняется парный контроль на одинаковом питании. Полный фазовый performance gate следует после интеграции рубки. [Предварительные измерения](../../review/HF-05/exterior/final/independent.md)

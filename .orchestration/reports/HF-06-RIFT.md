# HF-06-001 · разлом

Production `21a694e69fff15f7020ac399d56d7d88d2f18640`, Build ID `RuHZqYA7XDliHCIXOQ0L2`, fixture `OQ0ZOwv9ajLgcx4jyrqNR`. Ассет до ремастера взят из `277d9bd`. [Манифест](../../review/HF-06/revision3/integrated/gate/manifest.txt) · [Исходный GLB](../../review/HF-06/baseline/inventory.json)

| Модель | Треугольники с инстансами | Байты GLB | Байты gzip |
| --- | ---: | ---: | ---: |
| Исходный разлом | 50 845 | 2 373 860 | 2 110 868 |
| HF-06 LOD 0 | 542 449 | 2 430 812 | 2 121 181 |
| Отдельный LOD 1 | 186 701 | 2 257 348 | 1 966 493 |
| Отдельный LOD 2 | 39 915 | 1 472 416 | 1 358 973 |

LOD 0 использует 90,4% цели в 600 000 треугольников. Уступы со сколами, щели и осыпь моделируются геометрией. Новые сколы видны на левой бровке в P. Камера, проекция, 4× MSAA и положение донной фауны сохранены. [Сравнение W](../../review/HF-06/revision3/integrated/W-rift-comparison.jpg) · [Сравнение P](../../review/HF-06/revision3/integrated/P-rift-comparison.jpg) · [Привязка бровки](../../review/HF-06/baseline/portrait-rock-anchors.json)

При переразвёртке масштаб материала на отвесных стенах и плоских пластах рассчитан отдельно. На шести контрольных точках в готовом GLB отношение масштаба вдоль двух осей составляет 1,10–1,57 вместо 3,09–4,04 в предыдущем варианте. На главной грани повтор занимает 2,23 × 2,02 м. Три JPEG Rock Face 03 побайтово совпадают с исходными. Gzip увеличился на 10 313 байт относительно исходного GLB. [Замер UV](../../review/HF-06/checks/packed-uv-metric.json) · [Нейтральный скол до](../../review/HF-06/rift/revision3/studio/chip-before.png) · [После](../../review/HF-06/rift/revision3/studio/chip-after.png)

Все 16 физических шаблонов замкнуты и ориентированы наружу. На 8 пластах добавлено по две UV-развёртки с теми же поверхностями, поэтому GLB содержит 24 группы инстансов и основание с одним общим материалом. Позиции и индексы исходного массива совпадают в LOD 0 и 1. Архивный LOD 2 упрощает фоновую стену до 8 135 треугольников. [LOD и упаковка](../../review/HF-06/rift/revision3/runtime-report.json) · [Структура оболочек](../../review/HF-06/rift/revision3/shells-lod0.json) · [Контракт UV](../../review/HF-06/rift/revision3/uv-alias-contract-lod0.json)

Две обзорные нейтральные пары показывают толщину полок, нависающие края, связь уступа с основным массивом и разнесённые стены. Ритм выступов правого дальнего эшелона различим на нейтральном рендере. В W/P на 115 м ступени читаются слабее за ближней стеной и медузой. [Уступ до](../../review/HF-06/rift/revision3/studio/escarpment-before.png) · [После](../../review/HF-06/rift/revision3/studio/escarpment-after.png) · [Дальние стены до](../../review/HF-06/rift/revision3/studio/walls-before.png) · [После](../../review/HF-06/rift/revision3/studio/walls-after.png)

Новая геометрия оставляет путь камеры свободным в радиусе 0,75 м на всех 1 624 контрольных точках W/P, включая всплытие. Браузер отправляет 260 443 треугольника разлома в S9/S10 и 542 449 на подходе и в S11. Фрустум отсекает невидимые группы, сохраняя LOD 0. Перепроверка нового загрузчика на исходной модели подтвердила совпадение пикселей у подхода и на 115 м. [Дистанция до пути](../../review/HF-06/revision3/integrated/gate/clearance.json) · [Счётчики](../../review/HF-06/revision3/integrated/rift-comparison.json) · [Загрузчик дерева](../../review/HF-06/tree-regression/ownership/independent.md)

`npm run build` прошёл для production и fixture, `npm run check` прошёл 11/11, `npm run test:e2e` прошёл 14/14. В сценариях проверены обе ветки, возвращение ко входу, проекция CRT, всплытия и offline после готовности. Точные записи подтверждают 49 м, 115 м и возврат на 0 м в W и P. [Статические проверки](../../review/HF-06/revision3/integrated/gate/check.log) · [Сценарии](../../review/HF-06/revision3/integrated/gate/e2e.log) · [Запись W](../../review/HF-06/revision3/gate/voyage-exact/wide/voyage.mp4) · [Запись P](../../review/HF-06/revision3/gate/voyage-exact/tall/voyage.mp4)

Чистый повтор генерации дал те же SHA для всех трёх LOD до и после упаковки. Валидатор GLB завершился без ошибок. Он сообщает, что tangent space вычисляется при загрузке. Независимая приёмка ассета завершилась PASS на точной рабочей модели. [Доказательства повторной генерации](../../review/HF-06/rift/revision3/reproducibility.json) · [Манифест нейтральных пар](../../review/HF-06/rift/revision3/studio-manifest.json) · [Воспроизведение](../../art/seafloor/rift-remaster/README.md) · [Независимая приёмка](../../review/HF-06/rift/revision3/independent.md)

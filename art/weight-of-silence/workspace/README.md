# Quiet Beyond · WS-05 workspace

## Вариант постановки

Для рабочего кинокадра используется новый набор записей, основанный на тех же функциях волн и поглощения. Крупные формулы и линии графиков сохраняют контраст на удалении. Сохранены 53 260 треугольников, координаты опор и quad экрана. Упакованный GLB имеет 2 875 180 байт, SHA-256 `dde0d8cb9111ba9aab25084f381b48189f9e0297cd3260c010a06952bb1a0d61`. Ранние измерения и студийные кадры ниже описывают первую версию.

```sh
output=review/WS-05/workspace/notebook-scene
python3 art/weight-of-silence/workspace-notebook/build.py --font review/WS-02/notebook/source/Caveat-Regular.ttf --output "$output" --scene
"$BLENDER" -b -t 2 -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/workspace/build.py -- --output "$output" --notebook "$output/engineering-notebook.png"
bash art/weight-of-silence/workspace/pack.sh "$output"
```

[Экспорт и валидация](../../../review/WS-05/workspace/notebook-scene/) · [Трактовка исходных формул](../../../docs/weight-of-silence/RESEARCH_LAB.md)

Готовый компонент для интеграции, без изменения runtime/public/layout и общего Git. Исходная постановка: MASTER_SPEC §03.4/§08.4, V11/V12. Вода, островок, отражение и ARTYX OS остаются у ведущего; фазовый PASS этим отчётом не выставляется.

## Поставка

`review/WS-05/workspace/build/workspace.glb` — **2 925 052 байта**, SHA256 **`1f6496750ef0e67003099cc265f25c0f9667e44a1bdf0b71bc62b971446086fb`**. 53 260 треугольников, 17 primitives/материалов. `workspace-editable.blend` сохраняет всю сборку в метрах. `build.py` — единый сборочный рецепт из проверенных входов. В `DELIVERY.json` собраны фактические отчёты, в `evidence-manifest.json` — размеры и SHA доказательств.

Состав: проверенные деревянный стол, пустой деревянный стул и оранжевая шарнирная лампа; собственный алюминиевый ноутбук с настоящими отдельными клавишами, шарнирами и боковыми портами; три книги без выдуманных надписей; одна открытая тетрадь с реальными формулами, карандаш и полая глазурованная чашка с ручкой. На экране временно тёмное стекло. Произвольный рабочий стол/окна/надписи не добавлялись.

Одна рабочая геометрия LOD0 на всех дистанциях. Архивные LOD1/2: 27 517 / 12 335 треугольников, 2 606 224 / 2 333 528 байт. Их screen/paper/emitter/anchors не редуцируются. `lod-stand/contact.jpg` сравнивает силуэты одной камерой 210 с: LOD1 близок общему силуэту, LOD2 заметно упрощает резную спинку стула и для близкого кадра непригоден. В основной поставке он не используется. Skin и анимационных клипов нет.

## Геометрический контракт

Root Three **`[213,-173.148,-326.4]`**, rotation `[0,0,0]`, scale 1. Blender Z вверх, фронт −Y; glTF Y вверх, фронт +Z. Столешница local z=0.75, world y=−172.398. Мировой bbox всей сборки приблизительно x `[212.43279,213.78238]`, y `[-173.14812,-171.59338]`, z `[-327.00526,-325.42241]`.

`DisplaySurface` — отдельный quad, два треугольника, **0.32×0.18 м**, наклон назад **12°**, фронт +Z с положительной вертикальной составляющей. Центр world **`[213,-172.29,-326.55]`**. Материал `Runtime_screen_dark_glass`, пригодный для замены общим ARTYX OS. UV: низ слева `(0,0)`, низ справа `(1,0)`, верх справа `(1,1)`, верх слева `(0,1)`. Meshopt сохраняет quad; максимальное отклонение от source на уровне микрометров.

Мировые физические углы quad, порядок LB/RB/RT/LT:

| Угол | x | y | z |
|---|---:|---:|---:|
| LB | 212.84000 | −172.37802 | −326.53128 |
| RB | 213.16000 | −172.37802 | −326.53128 |
| RT | 213.16000 | −172.20197 | −326.56870 |
| LT | 212.84000 | −172.20197 | −326.56870 |

Точные исходные и упакованные координаты: `build/assembly-report.json` и `build/packed-report.json`. Source-вершины в assembly идут LB/RB/LT/RT; packed quad после дедупликации идёт LB/RB/RT/LT.

`ANCHOR_lamp_emission` world **`[212.62318,-171.70505,-326.53387]`**, local Three `[-0.376823,1.442947,-0.133892]`. Светящаяся поверхность: mesh `Lamp`, материал `desk_lamp_arm_01_light`. Корпус: `Lamp.001`, материал `desk_lamp_arm_01`. Для направления локального света ориентир — центр тетради world `[212.68,-172.392,-326.295]`; яркость и отражение согласует ведущий. Авторский стенд использует отдельный физический источник; он не встроен в GLB как дополнительный renderer/light rig.

`NotebookPaper` отдельно, материал `Engineering_notebook_real_formulas`, исходный разворот 1600×1080 без пересоздания надписей и без потери качества PNG. Шов и небольшой изгиб разворота сделаны геометрией. Материал алюминия содержит настоящую карту roughness 256², а не неэкспортируемый Blender Noise.

Опоры для контакта с островком, world bounds по нижним вершинам:

| Опоры | x | y | z |
|---|---|---|---|
| Стол | 212.48712…213.51288 | −173.14812…−173.14137 | −326.69797…−326.10202 |
| Стул | 213.34845…213.75383 | −173.14799…−173.14398 | −325.96741…−325.51093 |

Полные точки опор в `geometry-check.json → contacts`. Стул выдвинут вправо; спинка не перекрывает приближение к экрану. Минимальный зазор камеры до любой поверхности 0.1080 м на 224.95 с desktop, до столешницы; near 0.045 не пересекается.

## Проверки и кадры

- `geometry-check.json`: 50 лучей к центру и четырём внутренним углам quad в 180/195/210/218/230 с, desktop и portrait. Все впервые попадают в экран. Проверены 4002 позиции камеры на всём отрезке 180–230 с.
- `projection-report.json`: все четыре угла в кадре десяти поз, tolerance NDC 1.025. Финал desktop: bbox `[33.63,60.23]…[1246.37,693.58]` при 1280×720. Portrait: `[15.19,325.82]…[374.81,520.92]` при 390×844. Контракт центра/размера не менялся.
- `browser/contact.jpg` и десять исходных PNG: аппаратный Chromium с финальным GLB и фактическими камерами. В маршруте 210 с тетрадь видна под низким углом; текстуру и настоящие формулы дополнительно показывает верхний технический кадр `studio/details.png`.
- `laptop-before-after.jpg`: исходный ноутбук и исправленный в той же сборке, при одинаковой камере/метрах/нейтральном освещении, без тумана. Исходник при заданном screen center погружал нижнюю часть корпуса в стол на 18 мм. Исправленная крышка согласована с плоскостью quad; корпус тоньше, клавиши и экран не пересекаются. Первые проверки обнаружили пересечение крышки с quad и перекрытие спинкой — оба устранены до финального GLB.
- `studio/side.png`: фактическая посадка лампы, пустой стул и целая композиция. Общие планы среды V11 требуют островка и отражения ведущего.
- `build/validation.log`, `build/workspace-lod1-validation.log`, `build/workspace-lod2-validation.log`: validator без ошибок. Информационные пустые nodes — сохранённые anchors. Исправлены вырожденные tangent экспортёра; форма/UV не меняются.

Chromium 158, ANGLE Intel ADL GT2: load/decode **161.2 мс**, подготовка **564.8 мс**. На 180/195/210 с видны все 53 260 треугольников, 17 draw calls. На 218/230 с штатный frustum убирает части сборки за кадром; LOD не переключается. CPU render submission p95 по десяти позам 0.4–1.0 мс. Это изолированный стенд, не полный GPU frame time или приёмка производительности всей сцены.

Plain GLB 7 879 012 байт; итог меньше на 62.9%. Исследованный lossless WebP раздувал перепакованные сканы до 8.8 МБ, поэтому он отклонён. Финальный WebP quality95 применяется только к девяти исходным картам 1K; тетрадь и roughness алюминия остаются PNG. Meshopt high: position16/normal12/uv16. Loader/декодер взяты из локального Three; сторонних runtime URL нет.

## Воспроизведение и права

Blender 4.5.3 LTS: `/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender`. Все .blend открываются с `-Y`, auto-execution отключён. Из корня репозитория:

```sh
node art/weight-of-silence/workspace/camera-probes.mjs
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 -Y --factory-startup --python-exit-code 1 -P art/weight-of-silence/workspace/build.py -- --output review/WS-05/workspace/build
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 -Y --factory-startup --python-exit-code 1 -P art/weight-of-silence/workspace/check-geometry.py
bash art/weight-of-silence/workspace/pack.sh
node art/weight-of-silence/workspace/projection.mjs
node art/weight-of-silence/workspace/browser.mjs
```

Стадии build/check/pack/browser, CPU studio/before, LOD export/pack/stand выполнены с кодом 0. `inspect-packed.mjs` принимает первым аргументом каталог node_modules установленного glTF Transform4.5.0. `review.py --layout wide --studio --seconds 195 210` снимает готовую сборку; `--seconds 0 --before-laptop` снимает пару до. `export-lods.py`, затем `pack.sh review/WS-05/workspace/build workspace-lod1` и аналогично lod2 создают архивные файлы; `lod-stand.py` сравнивает силуэт. `contact.py` собирает доказательные листы. Python compile, Node syntax, bash syntax и scoped `git diff --check` пройдены. Старые незавершённые диагностические рендеры не являются доказательством финальной модели; источником актуальных SHA служит manifest.

Точные SHA входов в `assembly-report.json`. Стол: [Wooden Table 02](https://polyhaven.com/a/wooden_table_02), Serhii Khromov, CC0 1.0. Стул: [Painted Wooden Chair 01](https://polyhaven.com/a/painted_wooden_chair_01), Kuutti Siitonen, CC0 1.0. Лампа: [Desk Lamp Arm 01](https://polyhaven.com/a/desk_lamp_arm_01), Kuutti Siitonen (modeling/texturing), Yann Kervran (rigging), CC0 1.0. Сканы взяты из уже проверенных `review/WS-02/assets/source/`; их metadata и права сохранены там же. Арматура лампы не требуется и не экспортируется. Ноутбук, книги, бумажная геометрия, чашка, карандаш и roughness алюминия — собственная геометрия/материалы ARTYX. Разворот — реальный собственный `review/WS-02/notebook/first/engineering-notebook.png`, подтверждённый WS-02. Никаких Apple logos, системных ресурсов, внешних UI или новых загрузок сторонних ассетов нет.

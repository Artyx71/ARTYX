# Страж R3 · только базовый цвет

Кандидат для независимого повторного ревью. **Фазовый PASS не выставлен.** По production A/B ведущего источник чёрных провалов находился в baseColor. R3 заменяет только эту карту; нового скульпта, ретопологии, нормалей или UV нет.

## Поставка

`review/WS-03/guardian/sculpt-r3/guardian-lod0.glb` — **3 244 760 байт**, SHA256 **`1095054b33426ece20ed141aef771c10ad46b2720f594bda2f25f3be630a38c1`**. 185000 треугольников, один primitive и один материал, три прежних PBR-слота 2048². Размер увеличился относительно a360 на300088 байт; разрешение и число GPU-текстур не увеличены.

LOD1: SHA `62821c7a826f8121fac7d7daa2a43a555769f14dd3451f2715dbb7ed93452070`, 2198340 байт. LOD2: SHA `4c093d7218c0c9f19f86cafda54c6bb200a4a6317f35fc951dd8a47cbcb77614`, 1374648 байт. Это прежние архивные геометрии R2 с обновлённым цветом. Они наследуют известные6 boundary edges каждого архива, в runtime используются исключительно185000 треугольников LOD0.

`texture-replacement-report.json` проверяет после повторного чтения Meshopt **побайтовое равенство** POSITION, NORMAL, TANGENT, TEXCOORD, индексов, режимов primitives, имён/матриц nodes и числа skins/клипов. Все transforms и anchors прежние. Другие текстуры сохранены побайтово. Каноническая геометрия берётся непосредственно из a360 GLB через glTF Transform, а не переэкспортируется из Blender.

cb5c и R2 a360, их Blender-сцены, модели и evidence не менялись; SHA повторно сверены. Runtime/public/layout/общий Git не затрагивались.

## Материал

Источник — реальный CC0 [Rock Surface](https://polyhaven.com/a/rock_surface), Amal Kumar. Точный diffuse-файл `review/WS-02/assets/source/rock_surface/rock_surface_Diffuse_2k.jpg`, SHA256 `00b52fc626948b0bb4a3ebe4c6513d75d19cc8ff50c3bc92567d66002836877b`; лицензия и исходные metadata уже проверены в WS-02. Других сторонних загрузок нет.

В `rebake-albedo-r3.py` фотография смешивается по пространственным XZ/XY/YZ с весами0.5/0.3/0.2. Координаты непрерывны в пространстве и не зависят от нормалей полигонов. Сдержанная холодная минеральная вариация добавлена низкочастотным полем; это не замена однотонной clay. Нормали, металлическость, roughness, интенсивности PBR и влажный характер поверхности остаются из R2.

Запекание EMIT на самой LOD0, CPU3threads, 1sample, 2048², margin64px. Обнаружено: Cycles делает alpha=1 и на незаписанных чёрных texels, поэтому alpha не использована как маска покрытия. После обычного bake оставалось1092828 незаписанных texels; они заполнены распространением соседнего фотографического цвета через8 уровней push/pull-пирамиды. Значения записанных фотографических texels не изменены. В окончательной карте незаписанных texels0; RGB-диапазоны65…119/67…122/67…120. Это исключает чёрный фон атласа как источник пятен при фильтрации и минификации. Резкие тональные границы части старых граней R2 всё ещё видны; художественная оценка остаётся независимой.

`guardian-r3-editable.blend` сохраняет прежнюю геометрию, новый цвет и временный процедурный материал-рецепт. `albedo-build-report.json` содержит mesh/UV/normal signature до/после, параметры и SHA входов. Запекание вспомогательное; готовый GLB собирается `replace-albedo-r3.mjs` точечной заменой baseColor-изображения на lossless WebP.

## Проверки и кадры

- `production/{desktop,portrait}/{45,77}-production.png` —4 настоящих кадра с исходным светом.
- `production/{desktop,portrait}/{45,77}-albedo-only.png` —4 кадра той же модели без освещения и тумана, только baseColor.
- `desktop-comparison.jpg` и `portrait-comparison.jpg` — R2 production / R3 production / R3 albedo-only при тех же ракурсах.
- `capture-report.json`: точный SHA1095, scene `64974de95da350b6553733e29a6dbf5b67c2f38b`, BUILD_ID `XOFbGMW9atAJ34oOfZk5T`,2 успешных перехвата GLB,8 кадров, console/page errors0.
- `guardian-lod{0,1,2}-validation.log`: validator без ошибок. Пустые anchor nodes дают информационные сообщения.
- `R3_DELIVERY.json` и `r3-evidence-manifest.json`: полная сводка и контрольные суммы.

Каждый формат снимался отдельной страницей. Production запущен из подготовленного snapshot64974de на проверенном свободном43824. Модель заменялась только через Playwright route.fulfill внутри страницы. Собственный server остановлен через Ctrl-C своей PTY, порт освобождён. Полный GPU timing приложения здесь не измерялся; обновление одного канала не является приёмкой всей сцены.

## Воспроизведение

Blender4.5.3LTS, запуск `-Y` без auto-execution:

```sh
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 -Y --factory-startup --python-exit-code 1 -P art/weight-of-silence/guardian/rebake-albedo-r3.py
```

Затем `replace-albedo-r3.mjs <node_modules glTF Transform4.5.0>` использует локальные NodeIO, MeshoptEncoder/Decoder и sharp, заменяет изображение и проверяет точность остальных каналов. `capture-r3.mjs` снимает production и albedo-only на43824; `contact-r3.py` собирает неизменённые кадры в листы. Blender, SDK replacement/assertions,8 browser captures,3 validate, Python compile, Node syntax и scoped `git diff --check` завершились с кодом0. Медленный полноразмерный padding был остановлен и заменён многоуровневым O(N); в итоговом рецепте используется только новый метод.

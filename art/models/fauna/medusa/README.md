# Медуза · Blender LOD и контракт пульсации

Вход `25873faee6f11a73b5ad097cdda2fb61aede47a0`, Blender 4.5.3 LTS. Собственная геометрия ARTYX. Исходник — `build.py`, снимки входной геометрии — `inputs/`. Seed 2049 — идентификатор; случайных выборок нет.

LOD 0 содержит 109 152 треугольника при ориентире 140 000. LOD 1 содержит 9 248 треугольников и 384 отрезка. LOD 2 содержит 1 486 треугольников и 116 отрезков. Каждый вариант использует пять объектов и пять материалов. Стенки купола и завёрнутый край образуют `gelatinous_umbrella`, внутри проходят разветвлённые объёмные каналы. Ротовые лопасти имеют толщину и складчатые края, а краевые нити собраны трубками с переменным сечением.

После выпуска добавлены складки внутренней стенки, вторичные ветви каналов, новые краевые нити и запаздывание мягких тканей относительно сокращения купола. Геометрия и фазы собраны в `review/FAUNA-V2/medusa-tuned`. Сопоставление с прежним Blender-исходником из `review/HF-04/double-detail/medusa/medusa.blend` снимается через `render_detail.py`. Формула пульса для glTF-клипа и нейтрального стенда задана в `pulse.py`. [Научные источники](../../../../docs/high-fidelity/FAUNA_MOTION.md)

## Восстановление

Снимок входов уже сохранён. `capture-inputs.mjs` требуется только на указанном входном SHA и проверяет HEAD. Генерация staging и редактируемого `.blend` из корня:

```sh
TMPDIR=/home/artyx/.cache/artyx-hf-work ~/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender --factory-startup -b -t 2 --python-exit-code 1 -P art/models/fauna/medusa/build.py -- --out review/HF-04/quality-jelly/staging --evidence review/HF-04/quality-jelly
```

Нейтральные CPU-кадры двух фаз, без fog/post/compositor/denoise:

```sh
TMPDIR=/home/artyx/.cache/artyx-hf-work ~/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender --factory-startup -b -t 2 --python-exit-code 1 -P art/models/fauna/medusa/render.py -- --source review/HF-04/quality-jelly/medusa.blend --evidence review/HF-04/quality-jelly
```

Для длительного рендера использовать detached процесс с записью PID/log/exit. `--draft` создаёт один shape-check, `--resume-unchanged` переиспользует только уже готовые before/LOD1. Renderer удаляет прежние LIGHT/CAMERA, восстанавливает одинаковый студийный свет и камеру, а после кадров возвращает локальные scales/weights к базе. Для glTF LINES в CPU добавляются явно описанные curve helpers с радиусом 1,6 мм; в staging их нет, перед сохранением `.blend` они удаляются.

Проверки требуют Python из поставки Blender (NumPy 1.26.4), glTF Transform CLI 4.5.0 из offline cache:

```sh
~/.local/share/artyx-tools/blender-4.5.3-linux-x64/4.5/python/bin/python3.11 art/models/fauna/medusa/verify.py --staging review/HF-04/quality-jelly/staging --evidence review/HF-04/quality-jelly --repeat review/HF-04/quality-jelly/repeat
```

`build.py --out ... --evidence ...` принимает любые назначенные каталоги. Контрольные hashes и фактические команды находятся в evidence. Артефакты и `.blend` живут в review; исходники и фиксированные JSON-входы — в art.

## Передача runtime

Все GLB Y-up, метр, origin 0, root и локальные базы identity. Blender координаты `(x,-z,y)` экспортируются в исходные Three.js `(x,y,z)`.

| Узел | Родитель | Движение | renderOrder |
|---|---|---|---:|
| jellyfish | scene | Root | 0 |
| mesoglea | jellyfish | bell.scale | 0 |
| gelatinous_umbrella | mesoglea | Только вместе с bell | 2 |
| radial_canals | mesoglea | Только вместе с bell; high TRIANGLES, низкие LINES | 1 |
| reproductive_organs | mesoglea | Только вместе с bell | 1 |
| trailing_tissues | jellyfish | strips.scale | 0 |
| oral_arms | trailing_tissues | Два morph weights | 1 |
| marginal_tentacles | trailing_tissues | Два morph weights | 1 |

Порядок morph: **wave_cos, wave_sin**. Это настоящие относительные POSITION targets в GLB, high дополнительно содержит NORMAL targets. Параметры текущего `pulseJelly` применяются без изменений:

```text
stroke = .68*sin(a) + .32*sin(2*a-.68)
width = 1+.096*stroke
bell.scale = [width,1-.134*stroke,width]
strips.scale = [width,1-.024*stroke,width]
weights = [cos(a-.55),sin(a-.55)]
```

Локальные дельты каждой мягкой ткани вычислены из финальной базы по исходной формуле:

```text
d=max(0,-y-.1)
p=.61*atan2(z,x)-1.75*d+offset
[dx,dy,dz]=[d*(.135*cos(p)+.037*sin(2.3*d+p)), .043*d*sin(p), .092*d*sin(p+.85)]
offset=0, PI/2
```

На каждом GLB сохранён `pulse`: 49 ключей за 2π/.9 сек, четыре канала — две группы scale и два weights. Генератор добавляет этот стандартный glTF-клип после Blender экспорта; morph targets создаются настоящими Blender shape keys. Runtime может продолжить процедурный pulse вместо AnimationMixer.

Купол сохраняет исходный радиус 1,0208206177 м. Новые мягкие ткани имеют внутренний запас XZ 0,997 / Y 0,999 перед вычислением дельт: их физическая толщина не расширяет исходный динамический envelope. В 65 фазах LOD0/2 расширение относительно исходного ближнего равно0; LOD1 сравнивается со своей исходной дальней геометрией, разница в пределах float32.

Материалы стандартные glTF metallic/roughness + vertex COLOR_0, BLEND/DoubleSide, без карт/внешних текстур и дополнительных glTF material extensions. Ключевые прозрачности high: shell.26, canals.47, organs.61, oral.63, tentacles.55; roughness.22/.32/.37/.35/.31. Пастельный перламутровый блик формируется цветом, гладкими нормалями и направленным отражением студийного света.

Ведущий после импорта восстанавливает `depthWrite=false`, `forceSinglePass=true` и renderOrder из таблицы/manifest; эти свойства также записаны в userData glTF-узлов. Пакет не содержит GLSL shallow-skylight: его включение и читаемость на P S4 проверяются при интеграции. Число экземпляров, routes, seed сцены и общий renderer этим заданием не менялись.

## Права и происхождение

Оригинальные исходники/меши/цвета ARTYX; создано локально Codex по поручению владельца. Сторонние модели, карты, шрифты, клипы и фото-пиксели не включены. Дополнительных внешних ограничений и обязательных атрибуций к проекту ARTYX нет. [MarLIN Aurelia aurita / Sue Scott](https://www.marlin.ac.uk/species/detail/2089) использован только как наблюдаемый reference строения купола, каналов, четырёх органов и лопастей; фотографии остаются у правообладателя. Дата обращения 2026-11-29. Сценовая длина мягких тканей сохраняется по контракту.

## Дополнительная детализация HF-04

Вариант с 69 104 треугольниками сравнивается с прежним LOD 0 на 33 880. Купол получил радиальные мышечные гребни и дополнительные краевые лопасти, каналы — вторичные ветви и округлое сечение, внутренние органы — складчатый профиль, мягкие лопасти — дополнительный рельеф и толщину, щупальца — локальные кольцевые утолщения. Отдельные LOD 1/2 побайтно повторяют предыдущую сборку.

Текущие артефакты находятся в `review/HF-04/double-detail/medusa/`. Для повторной сборки передай этот каталог в `--evidence` и его `staging` в `--out`. Семантическая проверка и `check-source.py` учитывают новый бюджет. `render_detail.py -- --before <предыдущий medusa.blend> --after <новый medusa.blend> --evidence <studio>` снимает два одинаковых нейтральных ракурса на фазах .9 и 5.3. Готовые кадры `before` переиспользуются, остальные переснимаются. Исходная предыдущая LOD 0 и нейтральный Blender-источник сохранены в `before/`.

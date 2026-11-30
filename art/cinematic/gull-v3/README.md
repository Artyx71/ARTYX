# CR-03 · Серебристая чайка

Лётная адаптация использует открытый оригинал Innerscene, CC0 1.0. У донора была стоячая поза со сложенным крылом и признаками кольцеклювой чайки. Сохранены непрерывная сетка головы, шеи и груди, UV, геометрия глаз, роговых створок и лап, а также профили отдельных маховых, кроющих и рулевых перьев. В ARTYX изменены пропорции, опущена голова, лапы убраны под хвост, у клюва добавлено малое красное пятно, крылья заново собраны в лётной позе из пера донора, нового объёмного основания и лётной палитры *Larus argentatus*. [Источник и разрешения](https://www.innerscene.com/tools/library/3d-parts/seagull-dc308258) · [Анатомический срез](../../../docs/cinematic/ASSET_SOURCING_FAUNA.md)

Риг имеет грудь, голову, хвост, плечи, локти, запястья и обе лапы. Веса перьевых слоёв следуют точкам крепления к движущейся поверхности. Для Blender используются метры, направление головы −X, верх Z. Стандартный экспорт GLB переводит верх в +Y Three.js. Движение камеры, координаты мира, скорость полёта и звук остаются в runtime. В NLA отдельны `Gull_FlapSlow`, `Gull_FlapFast`, `Gull_Glide`, `Gull_BankLeft`, `Gull_BankRight`, `Gull_Trim`. Крен внутри позы добавляет асимметрию крыльев, носа и хвоста без вращения общего корня.

Из корня репозитория, Blender 4.5.3 LTS. Папка evidence содержит локальные открытые исходники и артефакты, пути к Blender и glTF Transform можно заменить установленными версиями.

```sh
mkdir -p review/CR-03/sourcing/fauna review/CR-03/gull-v3
curl --fail --location 'https://www.innerscene.com/api/library/seagull-dc308258/download' \
  -o review/CR-03/sourcing/fauna/gull-innerscene.glb
sha256sum review/CR-03/sourcing/fauna/gull-innerscene.glb
# f6b24a79e8bbd78bba34f13a0bf9552622771a10f297497744f448759e2b3e9d
blender -b -t 4 --python-exit-code 1 -P art/cinematic/gull-v3/build.py -- \
  review/CR-03/sourcing/fauna/gull-innerscene.glb review/CR-03/gull-v3
node art/cinematic/gull-v3/pack.mjs /path/to/node_modules review/CR-03/gull-v3
blender -b review/CR-03/gull-v3/gull-v3.blend -t 5 --python-exit-code 1 \
  -P art/cinematic/gull-v3/review-motion.py -- review/CR-03/gull-v3
ffmpeg -i review/CR-03/gull-v3/motion.ffconcat -vf fps=24 -c:v libx264 \
  -pix_fmt yuv420p -movflags +faststart review/CR-03/gull-v3/motion.mp4
blender -b review/CR-03/gull-v3/gull-v3.blend -t 4 --python-exit-code 1 \
  -P art/cinematic/gull-v3/review-turntable.py -- review/CR-03/gull-v3
ffmpeg -framerate 12 -i review/CR-03/gull-v3/turntable/%04d.png -c:v libx264 \
  -pix_fmt yuv420p -movflags +faststart review/CR-03/gull-v3/turntable.mp4
```

Под `Gull_Skin` в Three.js находятся пять skinned primitives с одним glTF skin. Использовать SkeletonUtils.clone, общий AnimationMixer дерева и действующий контур GLTFLoader Meshopt. Процедурный мах на тех же костях отключается при воспроизведении клипов. Экспорт сохраняет три карты WebP, UV, нормали, vertex colors и веса. Манифесты записывают погрешность нормировки, число треугольников, вершин выгрузки, суставов и анимаций.

[Редактируемый Blender](../../../review/CR-03/gull-v3/gull-v3.blend) · [Meshopt GLB](../../../review/CR-03/gull-v3/gull-v3-lod0.glb) · [Риг и веса](../../../review/CR-03/gull-v3/rig-report.json) · [NLA и экспорт](../../../review/CR-03/gull-v3/packed-report.json) · [Нейтральные кадры](../../../review/CR-03/gull-v3/studio-review.jpg)

Замер исходника ARTYX дал 99 344 треугольника и размах 2,418 м. У выбранной версии 79 318 треугольников и размах 2,371 м. Размер Meshopt 1 398 160 байт, 45 814 вершин выгрузки, пять материалов. В Blender нет невзвешенных вершин, максимум два влияния на вершину. Замеры циклов подтвердили совпадение начальной и конечной позиций проверенных вершин и движение в теле клипа. Отличия в экранном масштабе и кадровая стоимость проверяются в приложении.

В студийной постановке видны серый верх, тёмные наружные маховые с белыми зеркальцами и розовые ноги. Текстура головы остаётся относительно гладкой на очень близком ракурсе, кроющие местами имеют регулярный ритм. Независимая художественная проверка и непрерывность в сцене относятся к общей приёмке CR-03. [Запись клипов](../../../review/CR-03/gull-v3/motion.mp4) · [Оборот](../../../review/CR-03/gull-v3/turntable.mp4) · [Суставы](../../../review/CR-03/gull-v3/rig.png) · [Каркас](../../../review/CR-03/gull-v3/wire.png) · [Деформации](../../../review/CR-03/gull-v3/animation-validation.json)

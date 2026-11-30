# Чайки, медузы, рыбы и донная фауна

Материалы первого прохода до `4a14e37`. В [AR-04](AR-04.md) два северных скана Smithsonian заменили обе процедурные губки, поэтому решения о губках и хэш бентоса ниже относятся к исходному проходу.

## Отбор

| Направление и кандидат | Сетка и материалы | Риг, стилистика и цена интеграции | Результат |
|---|---|---|---|
| Чайка · Innerscene **Seagull** | 64 854 треугольника, закрытые отдельные перья, плотная сетка головы и груди, UV и карты 2048² | CC0, статическая кольцеклювая чайка со сложенными крыльями. Готовый рабочий риг ARTYX уже поддерживает участки этого донора | Сохранены голова, корпус, хвост и второстепенные маховые, пересобраны пропорции и наружный контур. [Оригинал](https://www.innerscene.com/tools/library/3d-parts/seagull-dc308258) |
| Чайка · Innerscene **Coastal gull** | 37 828 треугольников, отдельные закрытые первостепенные маховые, небольшие карты 64² | CC0, статический силуэт с нераскрытым крылом. Отдельные перья сразу можно уложить в лётную форму | Скачан исходный GLB. Все десять наружных маховых каждого крыла взяты из этого набора, заново уложены и привязаны к плечу, локтю и кисти. [Оригинал](https://www.innerscene.com/tools/library/3d-parts/coastal-gull-26803928) |
| Чайка · Julian Johnson-Mortimer **seagull v1** | 224 344 треугольника, в превью читаются клюв, отдельные перья и вытянутая лётная форма | CC BY 4.0, клипов нет. Нужны скачивание, оптимизация, очный контроль UV и полный риг | Кандидат для ведущей птицы. Штатный Download API вернул 401, файл не использован. [Карточка](https://sketchfab.com/3d-models/seagull-v1-f3fa166ff6bd4ffe8133f6f6eed74d64) |
| Чайка · Animundo **Herring gull** | 1 040 треугольников, однотонные материалы без карт, упрощённые ноги и крылья | CC BY 4.0, шесть клипов, включая `fly`. Нет отдельных кистевых и локтевых костей. Простая интеграция фона | Прямой GLB доступен, сравнение проведено в CR-03. Для согласованности переднего и дальнего планов использованы два LOD одной модели. [Автор и GLB](https://animundo.app/animals/herring_gull/) |
| Чайка · Dayvable **Seagull**, Nodelete **Low Poly Seagull** | Dayvable 4 352 треугольника, специально для среднего и дальнего планов. Nodelete предупреждает о грубой карте оперения | У Dayvable базовые кости, CC BY, карточка Sketchfab помечена NoAI. У Nodelete CC0, зеркальная кинематика крыла в Blender 2.6 | Штатные файлы BlendSwap потребовали вход. Оба варианта ограничены для крупного плана. [Dayvable](https://blendswap.com/blend/30522) · [Nodelete](https://blendswap.com/blend/7419) |
| Медуза · Innerscene **Moon jelly** | 59 212 треугольников, видовая форма *Aurelia aurita*, 128 краевых щупалец, отдельные оральные лопасти и четыре гонады, пять карт 2048² | CC0, статическая сетка. Подходит под пульсацию ARTYX после объединения частей и двух morph targets | Скачан GLB. В Cinematic уже использовалась краевая бахрома. В этой итерации заменены внутренние мягкие ткани геометрией из 57 частей донора. [Оригинал](https://www.innerscene.com/tools/library/3d-parts/moon-jelly-4bb68f4c) |
| Медуза · n- **Simple Moon Jellyfish** | Около 5 500 треугольников и UV. Детализация материала по карточке не подтверждена | CC BY 4.0, запечённая анимация. Готовый эффект пульса потребовал бы синхронизации с движением и течением ARTYX | Штатный Download API вернул 401. [Карточка](https://sketchfab.com/3d-models/simple-moon-jellyfish-baked-animation-3d911c511f2744ec9bfb99d46d2d6e14) |
| Медуза · Deivid Creates **Jellyfish** | 268 500 треугольников, узловая генерация формы | CC BY 4.0, автор публикует анимацию. Разбор материалов и экспорт Blender-узлов, сильное сокращение сетки для нескольких экземпляров | В резерве. Для сцены предпочтена видовая Aurelia с сохранением прозрачных слоёв. [Карточка](https://sketchfab.com/3d-models/jellyfish-c8ba1a3e4ca54af099e62cd89ba1b661) |
| Медуза · Grab3D **Jellyfish** | 800 000 треугольников, три карты 4096², красный купол и плотные ветвистые лопасти | CC0, статическая модель с раскрытым использованием Meshy, по форме ближе к цианее. Потребовалась бы серьёзная переработка и полная адаптация материала | Зрительный кандидат по плотности ткани. Не импортирован в сцену. [Модель](https://grab3d.com/models/animals/jellyfish/) · [Лицензия](https://grab3d.com/dl/jellyfish/LICENSE.txt) |
| Бентос · Smithsonian NMNH **Paragorgia arborea**, USNM 1010787 | 150 000 треугольников, UV и три карты 4096², ветви с выраженными узлами полипов | CC0, полный веер собирается из музейного фрагмента срезанных ветвей. Существующие инстансы используют новый меш и карты | Введена вместо второй вариации Lophelia. Ближняя и фоновая формы содержат 22 200 и 4 800 треугольников. Взята проверенная копия CR-03. [Каталог](https://3d.si.edu/object/3d/b5042d3e-47cf-43e5-9340-f209069606f3) · [Исходный GLB](https://3d-api.si.edu/content/document/3d_package:b5042d3e-47cf-43e5-9340-f209069606f3/resources/Paragorgia_arborea-150k-4096_std.glb) |
| Бентос · Smithsonian NMNH **Madrepora oculata**, USNM 1110233 | Каталог заявляет 150 000 треугольников для низкой детализации. Разветвлённая форма коралла подходит для редких куртин | CC0, сухой скан, потребуются редукция сетки и материал живой колонии | Сервер исходного GLB вернул HTML `Request Rejected`. Выбрана доступная колония Paragorgia. [Каталог](https://3d.si.edu/object/3d/madrepora-oculata:b4483e35-f8b9-43b3-8c51-98f5af7e0da9) |
| Бентос · squireM **Cold water coral**, Rockall Bank | 417 094 треугольника, музейная фотограмметрия с локальными кораллитами | CC BY 4.0, статический. Высокая цена редукции, хорошо подходит региону | Резерв. В сцене уже используется другой подтверждённый музейный скан того же вида. [Rockall Bank](https://sketchfab.com/3d-models/cold-water-coral-lophelia-pertusa-36f52999a0b74de1be348c36c8dc3c26) |
| Губки · RISD **Sea Sponge**, Smithsonian **Spongia graminea tampa**, tevy **Yellow Vase Sponge** | RISD 500 000 треугольников, сухой скелет. Smithsonian сухой голотип из Флорида-Кис. tevy 270 треугольников и ярко-жёлтая окраска в проверенном превью | RISD CC BY 4.0, официальный канал Sketchfab. Остальные CC0. Для близкой северной формы критерии контура и материалов не пройдены | Оставлены текущие губки. Их силуэт остаётся зоной доработки, приемлемого холодноводного скана и подтверждённого прямого файла не найдено. [RISD](https://sketchfab.com/3d-models/sea-sponge-2cb7026ffacf4889bb265099b8460c7f) · [Smithsonian](https://www.si.edu/object/3d/spongia-graminea-tampa%3A89605c8a-2341-4e46-9868-95ad6f1c9bf4) · [tevy](https://tevy.dev/models/yellow-vase-sponge) |
| Рыбы · **world-fish-glb**, radiator **School of Herring**, NikoNappu **Baltic Herring** | Доступные видовые GLB, каждый около 19 700 треугольников в источнике с атласом 1024×640. Радиатор предлагает общую сетку стаи 39 392 треугольника. Балтийская сельдь — фотообразец | world-fish-glb CC0, штатная анимация и вариативность уже работают в ARTYX. radiator CC BY 4.0 и один общий клип. NikoNappu CC BY-NC-SA | Сохранены текущие оптимизированные видовые GLB, форма фаз плавания и реакция стаи. [world-fish-glb](https://huggingface.co/datasets/rxr1/world-fish-glb) · [radiator](https://sketchfab.com/3d-models/school-of-herring-9805dabc1d3f4cc1a09367fb5afad980) · [NikoNappu](https://sketchfab.com/3d-models/silakka-stromming-baltic-herring-b9fa4ef8431a4d87ab1a2d0e8aef9277) |

## Сверка с натурой

- Чайки. Фотографии Charles J. Sharp, Andreas Trepte и Fsphil показывают широкий локоть, выдвинутую кисть, сужение наружной части, короткое белое оперение на кромке маховых и поджатые лапы. Более плоский лоб и укороченный клюв сверены в боковом ракурсе. Изображения использованы для сверки формы. [Sharp](https://commons.wikimedia.org/wiki/File:Herring_gull_(Larus_argentatus)_in_flight.jpg) · [Trepte](https://commons.wikimedia.org/wiki/File:Larus_argentatus_in_flight.jpg) · [Fsphil](https://commons.wikimedia.org/wiki/File:Hering_gull_flight_(Larus_argentatus).jpeg)
- Лунная медуза. В фото Aurelia видны четыре подковообразные структуры и короткие прозрачные лопасти, отделённые от тонкой краевой бахромы. В сцене после замены лопасти заметно короче старых лент и видны под полупрозрачным куполом. [Museums Victoria, Rodney Start](https://collections.museumsvictoria.com.au/specimens/2533161) · [Monterey Bay Aquarium](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/moon-jelly)
- Бентос. Натурные съёмки MBARI показывают веерную форму с выраженными узлами полипов. Северная Geodia у NOAA и на арктическом участке в статье AWI имеет иной силуэт, чем яркая тепловодная губка tevy. [Paragorgia, MBARI](https://www.mbari.org/animal/bubblegum-coral/) · [Geodia, NOAA](https://oceanexplorer.noaa.gov/multimedia/explorations-22blue-econ-biotech-gallery-media-geodia-sponge/) · [Фотограмметрия AWI](https://pure.mpg.de/rest/items/item_3335027_1/component/file_3339384/content)
- Рыбы. Из фото сельди с Лабрадора и живой съёмки косяка сверены узкая спинка, серебряный бок, ветвистый хвост и распределение силуэтов по глубине. Сайка сверена со снимком Monika Blikås / IMR. [Фото сельди](https://commons.wikimedia.org/wiki/File:Clupea_harengus_Atlantic.jpg) · [Coastal Ecology](https://www.youtube.com/watch?v=nD5aFOns6lE) · [IMR](https://www.hi.no/en/hi/temasider/species/polar-cod)

## Использованные источники

| Источник, автор и лицензия | Использование и доработка |
|---|---|
| **Seagull**, Innerscene, CC0 1.0, атрибуция добровольная. Исходный SHA-256 `f6b24a79e8bbd78bba34f13a0bf9552622771a10f297497744f448759e2b3e9d`. [Оригинал](https://www.innerscene.com/tools/library/3d-parts/seagull-dc308258) | Поверхность и ватерлиния. Сохранены отдельные анатомические части, изменены профиль тела, положение лап, голова, длина клюва, сужены хвост и внешний профиль крыла. |
| **Coastal gull**, Innerscene, CC0 1.0, атрибуция добровольная. Исходный SHA-256 `7ee26c3b8dfea2e81a9f95b5743f419d235e629e8cf1f836e450d0e7e0776bb4`. [Оригинал](https://www.innerscene.com/tools/library/3d-parts/coastal-gull-26803928) | Поверхность и ватерлиния. Извлечены и переставлены десять первостепенных маховых каждого крыла. Раскладка по запястью, видовая тёмная окраска и белые зеркальца, веса по длине пера. Старые NLA-клипы и текущие траектории, крен и звук сохранены. |
| **Moon jelly**, Innerscene, CC0 1.0, атрибуция добровольная. Исходный SHA-256 `98d8d852533b17cb4d3c3ace4156dd84f2b7359719d46354ab0d16bd81b866ec`. [Оригинал](https://www.innerscene.com/tools/library/3d-parts/moon-jelly-4bb68f4c) | Подлёдная зона и разлом. Перенесены короткие ротовые лопасти, складки, манубриум. Масштабированы и смещены относительно купола, объединены в один mesh. Настроены альфа ткани и два морфа движения, скорректировано пропускание света через внешний купол. |
| **Paragorgia arborea**, Smithsonian NMNH Open Access, USNM 1010787, CC0 1.0, кредит музею по рекомендации издателя. Проверенная копия CR-03, SHA-256 `5be84c303fe40be837cc274a5e3cb797c979ad89dc151c7e4e7aeeff3f9c42cf`. [Каталог](https://3d.si.edu/object/3d/b5042d3e-47cf-43e5-9340-f209069606f3) | Донные куртины вокруг судна и у склона. Веер из четырёх изменённых ветвей, основание у дна, UV и текстуры музея, 512² WebP, два фиксированных LOD. Унаследованы распределение, инстансинг и отсечение, мягкое течение применено только к выбранному типу. |

Размер ведущей птицы на маршруте уменьшен до масштаба .74, визуальный размах около 1.69 м, с небольшой постановочной прибавкой для ближнего пролёта. Новый фон использует ту же геометрию после редукции и с картами 256². Верхние кроющие остаются немного регулярными в очень близком студийном ракурсе. [Студийное сравнение](../../review/asset-redesign/fauna/gull-studio-before-after.webp)

| Выходной GLB | Треугольники | Байты | SHA-256 |
|---|---:|---:|---|
| `gull-flight.glb` | 73 014 | 1 431 928 | `4883ffb9671167ea8bc02a4ad5f8f80b4440564a3e6d08a44800de2032e8cec5` |
| `gull-field.glb` | 10 206 | 255 012 | `51eb1b994983e95d6950796c1c4a40e117add754d34a8315059b1242a7f91122` |
| `jelly-orals.glb` | 79 036 | 1 162 728 | `5767858c5e7635b9cadd49a6962ff5c3b1bfb81bdd64bda8fb6332a03cf1d5d3` |
| `benthos-colonies.glb` | 94 199 для шести вариантов | 4 075 356 | `e280cefcc59f90149dac69c2debb466bfcff7026ed2cf453895c6b3f921d8480` |

До этапа на пять моделей чаек приходилось 396 590 треугольников. Теперь на один ближний и четыре дальних экземпляра приходится 113 838. Число материалов и костей на птицу сохранено. Все шесть клипов и отсутствие невзвешенных вершин проверены при Blender-экспорте, при Meshopt упакованные веса суммируются в единицу.

## Воспроизведение

Blender 4.5.3 LTS и glTF Transform 4.5.0. Аргумент `GLTF_MODULES` задаёт путь к `node_modules` установки glTF Transform, `WORK` — каталог исходников и временной сборки.

```sh
mkdir -p "$WORK/gull"
curl -fL https://www.innerscene.com/api/library/seagull-dc308258/download -o "$WORK/seagull.glb"
curl -fL https://www.innerscene.com/api/library/coastal-gull-26803928/download -o "$WORK/coastal-gull.glb"
curl -fL https://www.innerscene.com/api/library/moon-jelly-4bb68f4c/download -o "$WORK/moon-jelly.glb"

blender -b -t 4 --python-exit-code 1 -P art/cinematic/gull-v3/build.py -- \
  "$WORK/seagull.glb" "$WORK/gull" --coastal-donor "$WORK/coastal-gull.glb"
node art/cinematic/gull-v3/pack.mjs "$GLTF_MODULES" "$WORK/gull"
cp "$WORK/gull/gull-v3-lod0.glb" public/models/asset-redesign/gull-flight.glb
gltf-transform simplify "$WORK/gull/gull-v3-source.glb" "$WORK/gull-field-raw.glb" --ratio 0.14 --error 0.012
gltf-transform resize "$WORK/gull-field-raw.glb" "$WORK/gull-field-resized.glb" --width 256 --height 256
gltf-transform webp "$WORK/gull-field-resized.glb" "$WORK/gull-field-webp.glb" --quality 90
gltf-transform meshopt "$WORK/gull-field-webp.glb" public/models/asset-redesign/gull-field.glb --level medium

node scripts/asset-redesign/fauna-jelly.mjs "$GLTF_MODULES" public/models/cinematic/jelly-v3.glb \
  "$WORK/moon-jelly.glb" public/models/asset-redesign/jelly-orals.glb

blender -b -t 3 --python-exit-code 1 -P scripts/asset-redesign/fauna-benthos.py -- \
  "$WORK/smithsonian-paragorgia.glb" "$WORK/paragorgia.glb"
gltf-transform resize "$WORK/paragorgia.glb" "$WORK/paragorgia-512.glb" --width 512 --height 512
gltf-transform webp "$WORK/paragorgia-512.glb" "$WORK/paragorgia-webp.glb" --quality 89
node scripts/asset-redesign/fauna-colonies.mjs "$GLTF_MODULES" public/models/cinematic/colonies-v3.glb \
  "$WORK/paragorgia-webp.glb" public/models/asset-redesign/benthos-colonies.glb
```

Исходный комплект фауны и музейные снимки старой стадии доступны со ссылками из [CR-03](../cinematic/ASSET_SOURCING_FAUNA.md). В браузере после интеграции нужно сверить кадры поверхности в движении, подлёдную медузу, край разлома и донные силуэты на рабочих позах камеры.

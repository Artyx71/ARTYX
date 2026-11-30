# CR-03. Проба тканей донных организмов и криля

Адаптация текущих моделей, исходная геометрия `review/FAUNA-V2/benthos-tuned/staging/benthos-krill.blend`. Сторонние файлы в моделях отсутствуют. Для сравнения использованы фотографии [Smithsonian и NOAA](https://ocean.si.edu/ecosystems/coral-reefs/describing-new-deep-sea-corals-and-sponges), [экспедиции NOAA с губкой, актинией и офиурами](https://oceanexplorer.noaa.gov/multimedia/daily-image-media-20210226/), микроструктуры [актинии в атласе MarLIN](https://www.marlin.ac.uk/species/detail/1185) и наблюдения [полупрозрачного панциря эвфаузиид в материалах CMarZ и WHOI](https://cmarz.whoi.edu/ppt/QingdaoSG_May2010_ppt/Bucklin_Barcoding_CMarZ-SG_13may10.pdf). Эти материалы помогают оценить форму и ткани, видовая идентификация не заявлена.

Результаты в `review/CR-03/tissue-v3/`. В пяти парах Cycles использованы одинаковые камера, положение, свет и масштаб внутри каждой пары. У чашевидной и пальчатой губок заметнее переменная толщина устья, изгиб стенки и локальный рельеф. У актинии варьируются концы щупалец, центральная часть венчика по-прежнему выглядит слишком регулярной. У офиуры немного яснее спинные пластинки, форма лучей и шипов унаследована. Тёплый пигмент криля записан в цвет вершин. Просвечивание верхней части панциря присутствует в студийном материале Blender.

Вариант 1 020 084 байт, пять примитивов по одному материалу и без текстур. Рабочие названия и исходные треугольники сверены с `public/models/fauna/benthos-krill-lod0.glb`.

| Узел | Треугольники | Вершины с разрывами атрибутов |
| --- | ---: | ---: |
| `vase_sponge_lod0` | 26 476 | 14 048 |
| `finger_sponge_lod0` | 31 480 | 17 108 |
| `anemone_lod0` | 18 072 | 10 036 |
| `brittle_star_lod0` | 12 176 | 8 935 |
| `krill_lod0` | 4 320 | 3 105 |

SHA-256 `44e4de169576a5ab2e73f5340f433025e43da74c68c9558cc9707bf555a39c61`. При декодировании Meshopt значения `_PLEOPOD` побитно совпали со свежим Blender-экспортом и рабочим GLB. Загрузчик Three.js распознал все пять узлов и атрибуты, габариты после пересчёта локальной системы координат зафиксированы в `three-loader.txt`. Полость и рельеф губки входят в GLB. Действующая сцена использует собственный шейдер для пор и движения колоний, отдельный шейдер задаёт оптику криля. Просвечивание Blender не переносится в эти шейдеры. Кандидат сохранён для художественного сравнения. Замена в сцене и замеры браузерной стоимости не выполнялись.

Из корня репозитория, с существующей установкой Blender 4.5 и модулями `@gltf-transform/cli`, `meshoptimizer`:

```sh
blender -b -t 4 --python art/cinematic/tissue-v3/refine.py -- \
  --source review/FAUNA-V2/benthos-tuned/staging/benthos-krill.blend \
  --output review/CR-03/tissue-v3
node art/cinematic/tissue-v3/pack.mjs "$ARTYX_GLTF_NODE_MODULES" \
  review/CR-03/tissue-v3 public/models/fauna/benthos-krill-lod0.glb
python art/cinematic/tissue-v3/contact-sheet.py review/CR-03/tissue-v3 \
  /usr/share/fonts/liberation/LiberationSans-Regular.ttf
```

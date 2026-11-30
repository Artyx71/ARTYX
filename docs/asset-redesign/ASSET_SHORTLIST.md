# ARTYX_Open_Asset_Redesign · Отбор

Для статичных сканов и деталей клипы не нужны. Файлы проверяются отдельно от лицензии. Для Sketchfab штатная выдача оригинала требует авторизацию. Публичное превью используется для сравнения. [Download API](https://sketchfab.com/developers/download-api)

[Лёд, дальний берег и дрейфующие льдины](research-ice.md) · [Чайки, медузы, рыбы и донная фауна](research-fauna.md)

## Судно

| Кандидат | Геометрия, материалы и движение | Применимость |
|---|---|---|
| [Fishing Trawler · tevy](https://tevy.dev/models/fishing-trawler), CC0 | Стальной кормовой траулер около 28 м, отдельные узлы механизмов, три LOD, окраска и следы коррозии. Blender подтвердил 48 514 треугольников. | **Выбран.** Отдельные радар, винт и барабан подходят по масштабу. Основная сетка объединяет корпус и надстройку, расположение рубки и кормовой рампы отличается от ARTYX. |
| [Fishing trawler · Innerscene](https://www.innerscene.com/tools/library/3d-parts/fishing-trawler-dc4c76eb), CC0 | Модель около 50 м, портал и две сетевые лебёдки, материалы встроены в GLB. Исходник получен, корпус 28 332 треугольника, рубка 24. | Кормовая промысловая рампа и габариты надстройки расходятся с маршрутом. Сетка рубки чрезмерно проста для приближения. |
| [Stern Trawler · vinish.dev](https://vinish.dev/free-3d-models/fishing-boats-and-nets), CC BY 4.0 | 16-метровое судно с отдельными деталями, 31 254 треугольника, простой материал. | Меньше ARTYX. Силуэт интереснее, чем материал в крупном плане. Запасной кандидат. |
| [Portuguese Fishing Trawler · VirtualPhoto3D](https://sketchfab.com/3d-models/portuguese-fishing-trawler-d2324ad447784215b16510a929acf58d), CC BY | Аэроскан около 1 млн треугольников, натуральные пропорции и запечённый цвет, без клипов. | Высокая стоимость очистки фотограмметрии. Получение зависит от авторизованной загрузки. |
| [R/V Gunnerus · NTNU ShipLab](https://github.com/shiplab/gunnerus), CC BY-NC 4.0 для 3D | Производственная геометрия исследовательского судна. Модель структурирована по оборудованию. | Отклонён для интеграции из-за ограничений на коммерческое использование. |
| [Coastal Fishing Trawler · 3DAssets.dev](https://3dassets.dev/assets/transport-collection-hd-fishing-trawler-9644a09d), CC0 | Файл загружен. В Blender корпус ниже палубы содержит 888 треугольников и один основной материал. | Силуэт подходит для фона. Увеличение с 10,77 до 26 м подчеркнуло бы плоскую корму и бедность поверхности. |
| [Fish Market and Trawler Quay · 3DAssets.dev](https://3dassets.dev/packs/fish-market-and-trawler-quay), CC0 | Файл загружен. Базовые меши трёх секций корпуса содержат 428 треугольников суммарно. Отдельны окраска, рампа и сталь. | Удачный ордер работающей кормовой рампы. При близком проходе геометрия нижнего корпуса слабее tevy и Innerscene. |

Натурная сверка корпуса, палубной оснастки и размещения мостика по фото [R/V Falkor](https://schmidtocean.org/wp-content/uploads/fk151005-cruise-report-1.pdf) и [спусковым системам Falkor (too)](https://schmidtocean.org/launch-recovery-systems/).

Повторно проверены реальные меши, а не только габариты карточек. В исходнике tevy окрашенный корпус, палуба и надстройка используют один атлас. После сварки совпадающих вершин корпус с палубой образует отдельную связную компоненту на 4 956 треугольников. У Innerscene корпус отдельный, но мостик и надстройка вместе дают только 36 треугольников и потребуется подгонка 50-метровой рампы. Для примерки основного корпуса выбран tevy с сохранением координат палубных креплений ARTYX. [Состав импортированных файлов](../../review/asset-redesign/AR-01/hulls.log)

Патина борта. Выбрана [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet) с плоского листа. У [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal) и [Rusty Metal](https://polyhaven.com/a/rusty_metal) рёбра профнастила и жалюзи читались бы на гладких листах корпуса. Все три источника CC0.

## Разлом

| Кандидат | Геометрия и материал | Применимость |
|---|---|---|
| [Rock Face 01 · Dario Barresi](https://polyhaven.com/a/rock_face_01), CC0 | Скан с продольными пластами и тремя картами PBR. Blender подтвердил 20 174 треугольника. | **Выбран** на бровку и ближнюю стену. Слоистость задаёт геометрия, цвет адаптирован в воде. |
| [Rock Face 02 · Dario Barresi, Rico Cilliers](https://polyhaven.com/a/rock_face_02), CC0 | Более массивная скала, 29 566 треугольников, крупные трещины. | **Выбран** для двух задних контрфорсов. Поворот и масштаб согласованы с основным пластом. |
| [Coastal Cliff 01 · Rob Tuytel, Rico Cilliers](https://polyhaven.com/a/coastal_cliff_01), CC0 | Большая береговая стенка, сложный профиль, сухая прибрежная поверхность. | Резерв. Высокая стоимость вырезки и ретопологии для ближней зоны. |
| [Mountainside · Dario Barresi, Rico Cilliers](https://polyhaven.com/a/mountainside), CC0 | Уже используется тремя небольшими наложениями сверху существующих скал. | Базовый вариант для прямого сравнения. Узкая область исходного влияния. |

Натурная сверка по крупным ступеням, выраженной непрерывной стенке и отсутствию равномерной россыпи отдельных блоков. [NOAA · Headwall Scarp](https://oceanexplorer.noaa.gov/multimedia/daily-image-media-20200810/)

Протяжённые Coastal Cliff 01 и 02 заменили западные фрагменты, мелкие Rock Face 01 и 02 остались справа. Сопоставление с Coast Line 01 и три примерки описаны в [AR-05](AR-05.md).

## Рубка и коридор

| Кандидат | Геометрия и материал | Применимость |
|---|---|---|
| [Utility Box 02 · James Ray Cock](https://polyhaven.com/a/utility_box_02), CC0 | Выступающие крышки, рамки и крепёж, PBR. | **Выбран** для монтажной коробки на переборке, с уменьшением до полуметрового прибора. |
| [Vintage Radio Transceiver · Mateusz Sadek](https://polyhaven.com/a/vintage_radio_transceiver), CC0 | Раздельные рация, циферблат, микрофон, кабели и динамик. PBR с потёртой краской и рифлением ручек. | **Выбран** для поста связи слева от CRT. Полевая антенна и телеграфный ключ исключены. |
| [Industrial Wall Lamp · Kuutti Siitonen](https://polyhaven.com/a/industrial_wall_lamp), CC0 | Литой кронштейн, клетка и стекло с раздельными материалами. | **Выбран** для переборки у приборов. Размер и направление света проверены из рубки и у CRT. |
| [Industrial Pipe Lamp · Mateusz Sadek](https://polyhaven.com/a/industrial_pipe_lamp), CC0 | Основание на болтах, патрон и стекло. | Модель проверена в Blender. Настольное крепление требует переделки для переборки. |
| [Hanging Industrial Lamp · Kuutti Siitonen](https://polyhaven.com/a/hanging_industrial_lamp), CC0 | Защитная клетка, стекло, кабель, длинная подвеска. | Полный габарит мешает низкому проходу. Резерв, если есть подходящая короткая сборка. |
| [Television 01 · Poly Haven](https://polyhaven.com/a/television_01), CC0 | Детализированная рамка и стекло, деревянный корпус. | Ориентир по пропорциям стекла. Существующий CRT связан с HTML и имеет подходящий промышленный кожух. |

Натурная сверка по плотности оборудования, высоте перил и расположению постов по [виртуальному туру Falkor](https://schmidtocean.org/rv-falkor-tour-archive/) и [фото поста управления](https://schmidtocean.org/wp-content/uploads/Annual-Report-Online.pdf).

Для коридора выбран [Life Jacket · PierreB3D](https://polyhaven.com/a/life_jacket), CC0. В меше 8 968 треугольников, швы, стропа и металлическая пряжка имеют объём. Масштаб и крюк соответствуют месту старой штормовки. [Grab3D Life Jacket](https://grab3d.com/models/props/life-jacket/) под CC0 имеет более яркую современную форму, [kernelCAD Life Jacket](https://kernelcad.com/catalog/marine/life-jacket/) под CC0 слишком условен для близкой стены. Модели статичны.

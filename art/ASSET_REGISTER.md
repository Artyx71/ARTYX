# Реестр ассетов ARTYX

Геометрия, анимация и звук созданы для проекта. Для освещения и материалов используются локальные производные фотографических ассетов Poly Haven по [CC0](https://polyhaven.com/license). Интерфейс использует системные Arial и monospace.

| ID | Автор и исходник | Экспорт и использование |
|---|---|---|
| Янтарный буй | ARTYX, [геометрия Blender, материалы и воспроизведение](buoy/README.md) | Линза Френеля, швы, ограждение и запечённая коррозия. HF-03 добавляет крепёж и карту шероховатости мокрой эмали с сохранением силуэта. Видео в обеих ориентациях используют исходную постановку этой сцены. [Отчёт HF-03](../.orchestration/reports/HF-03-BUOY.md) |
| Полярный лёд | ARTYX, `scene/environment/build_iceberg.py` в океанском виджете | `public/models/iceberg.glb`, метры, обе стороны ватерлинии. HF-03 добавляет сколы и слои в прежних габаритах, сохраняя 29 116 треугольников и карты материала. [Отчёт HF-03](../.orchestration/reports/HF-03-ICE.md) |
| Экспозиция неба | Sergey Rudavin, Jarod Guest, [Mud Road Pure Sky](https://polyhaven.com/a/mud_road_puresky), CC0 | [Подготовка](sky/clouds.py) холодной верхней полусферы 8192×2048 и 2048×512 из фотографической панорамы |
| Рассеянное освещение | Greg Zaal, [Kloofendal Overcast Pure Sky](https://polyhaven.com/a/kloofendal_overcast_puresky), CC0 | HDR 512×256 для отражений в металле, оперении и коже |
| Разломы льда и снег | Amal Kumar, [Marble Cliff 03](https://polyhaven.com/a/marble_cliff_03), и Rob Tuytel, [Snow 02](https://polyhaven.com/a/snow_02), CC0 | Карты нормалей сканов, укладка в мировых координатах в зависимости от уклона льда |
| Донные отложения | Rob Tuytel, [Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02), CC0 | Фотографическая текстура гальки и песка, адаптированная для подводного освещения |
| Прибрежные выступы на дне | Rob Tuytel и Rico Cilliers, [Coast Land Rocks 02](https://polyhaven.com/a/coast_land_rocks_02), CC0 | [Скрипт подготовки](seafloor/prepare.py) и `public/models/coastal-shelf.glb`. HF-03 уточняет форму кромок по фотоскану с прежними габаритами, топологией и картами. Тринадцать позиций используют общую модель с отсечением вне кадра. [Отчёт HF-03](../.orchestration/reports/HF-03-SHELF.md) |
| Вода и небо | ARTYX, `scene/water`, `scene/environment` | Шейдеры WebGL, уровни desktop и balanced |
| Судно и рубка | ARTYX, [реестр судна](models/REGISTER.md) | Две части с общим origin. В LOD 0 экстерьер использует 438 088 треугольников с учётом экземпляров, интерьер — 288 563. У обеих частей есть отдельные LOD 1 и LOD 2. [Экстерьер](models/ship-remaster/README.md) · [Интерьер](models/ship-interior/README.md) |
| Горбач | ARTYX, [Blender-исходник и материалы](models/fauna/whale/README.md) | LOD 0 и 2 из Blender, средняя геометрия и анимация из `scene/creatures/`. Экспорт `public/models/fauna/humpback-lod*.glb`. |
| Чайка | ARTYX, [Blender-исходник и лицензии](models/fauna/gull/README.md) | Отдельные LOD с сочленениями прежнего полёта. Экспорт `public/models/fauna/gull-lod*.glb`. |
| Сельдь и сайка | ARTYX, [Blender-исходник и материалы](models/fauna/pelagic-fish/README.md) | Ближние экземпляры с PBR-картами используют исходные посев и фазы хвоста. Экспорт `public/models/fauna/silver-fish-lod0.glb` и `polar-cod-lod0.glb`. |
| Медузы | ARTYX, [Blender-исходник и материалы](models/fauna/medusa/README.md) | Геометрия купола, каналов, половых желёз, лопастей и щупалец. Экспорт `public/models/fauna/medusa-lod*.glb` с двумя тканевыми морфами. |
| Донные колонии и криль | ARTYX, [Blender-исходник и материалы](models/fauna/benthos-krill/README.md) | Кораллы, горгонарии, губки, актинии и офиуры сгруппированы на склонах промоины. Ближний и дальний уровни используют общие GLB с восемью формами. Экспорт `public/models/fauna/benthos-krill-lod*.glb`. |
| Музыка | ARTYX, [генератор](audio/generate.py), Python и ffmpeg | Три синхронные оригинальные 18-секундные петли Ogg Vorbis, без атрибуции третьим лицам |
| Поверхностные волны | ARTYX, [генератор](audio/surface.py) | Оригинальный стереосинтез семи накатов, петля `public/audio/surface-swell.ogg`, загрузка после включения звука |
| Среда и события | ARTYX, `audio/Mix.ts` | Синтез Web Audio на устройстве, без семплов |
| Постеры | ARTYX, [захват сцены](../scripts/capture.mjs) с флагом `--posters` | Двенадцать видов в разрешениях 1280×720, 3840×2160 и 780×1688 для загрузки, reduced motion и отказа WebGL |

Скальные уступы наружной ветки смоделированы в Blender для маршрута 49–115 м. В HF-06 разлом получил слоистые полки, объёмные сколы, осыпь и дальние стены. Исполняемая модель `public/models/rift.glb` использует полный LOD 0 на 542 449 треугольников. Генератор отдельно экспортирует LOD 1 на 186 701 и LOD 2 на 39 915 треугольников. Цвет, нормали и карты материала взяты из фотоматериала Dario Barresi и Rico Cilliers (CC0). [Rock Face 03](https://polyhaven.com/a/rock_face_03) · [Воспроизведение Blender](seafloor/rift-remaster/README.md) · [Отчёт HF-06](../.orchestration/reports/HF-06-RIFT.md)

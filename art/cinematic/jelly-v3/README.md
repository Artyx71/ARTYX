# CR-03 · Лунная медуза

В адаптации сохранены авторские ARTYX внутренние каналы, четыре гонады, геометрия ротовых лопастей и их относительные morph targets. Купол стал более низким, при этом восемь неравномерных краевых участков уплотняют стенку. Пространственная диффузность задаётся цветом и альфой отдельных вершин. Тонкая покровная ткань оставляет видимыми каналы, выворот кромки рассеивает больше света, гонады получили сдержанный сиреневый оттенок.

128 щупалец адаптированы из отдельно выпущенной модели *Aurelia aurita* Innerscene по CC0 1.0. Перенесены именно геометрия и UV. Щупальца собраны в один меш, ретаргетированы на неровную кромку и дополнены двумя настоящими shape keys с разными фазами. Происхождение остальных сеток — ARTYX. [Innerscene и CC0](https://www.innerscene.com/tools/library/3d-parts/moon-jelly-4bb68f4c) · [Морфология MarLIN](https://www.marlin.ac.uk/species/detail/2089) · [Гидродинамика пульса](https://pmc.ncbi.nlm.nih.gov/articles/PMC4203578/)

Из корня проекта, Blender 4.5.3 LTS. Старый проект восстанавливается по [авторскому генератору](../../models/fauna/medusa/README.md).

```sh
mkdir -p review/CR-03/sourcing/fauna review/CR-03/jelly-v3
curl --fail --location 'https://www.innerscene.com/api/library/moon-jelly-4bb68f4c/download' \
  -o review/CR-03/sourcing/fauna/moon-jelly-innerscene.glb
blender -b -t 5 --python-exit-code 1 -P art/cinematic/jelly-v3/build.py -- \
  --source review/FAUNA-V2/medusa-tuned/medusa.blend \
  --donor review/CR-03/sourcing/fauna/moon-jelly-innerscene.glb \
  --out review/CR-03/jelly-v3
node art/cinematic/jelly-v3/pack.mjs /path/to/node_modules \
  review/CR-03/jelly-v3 public/models/fauna/medusa-lod0.glb
blender -b review/CR-03/jelly-v3/jelly-v3.blend -t 5 --python-exit-code 1 \
  -P art/cinematic/jelly-v3/review-motion.py -- review/CR-03/jelly-v3
ffmpeg -framerate 6 -i review/CR-03/jelly-v3/motion/%04d.png -vf fps=24 -c:v libx264 \
  -pix_fmt yuv420p -movflags +faststart review/CR-03/jelly-v3/motion.mp4
```

Узлы `jellyfish`, `mesoglea`, `trailing_tissues`, пять исходных имён mesh, родительство, порядок morph `wave_cos, wave_sin` и четыре канала клипа `pulse` проверены после Meshopt-декодирования. Массивы семплов клипа совпадают с исходным GLB. Three.js продолжает применять текущую процедуру `pulseJelly`; добавление AnimationMixer в runtime означало бы двойное применение деформации. Используются существующие настройки прозрачности и принудительный одиночный проход.

Кандидат имеет 88 672 треугольника, пять примитивов и пять материалов. До адаптации было 109 152 треугольника. Сжатый GLB занимает 1 269 160 байт против 934 572 прежних. Дополнительный объём связан с новой мелкой бахромой, атрибутами вершин и morph deltas. В WebGL применяется BLEND и неоднородная альфа. Внутреннее преломление среды здесь аппроксимировано. Согласованные студийные сравнения показывают более читаемые ткани и короткий край. Внутренние лопасти на крупном ракурсе всё ещё имеют упрощённую полосчатую форму.

[До и после](../../../review/CR-03/jelly-v3/jelly-comparison.jpg) · [Blender](../../../review/CR-03/jelly-v3/jelly-v3.blend) · [Meshopt GLB](../../../review/CR-03/jelly-v3/jelly-v3-lod0.glb) · [Запись пульса](../../../review/CR-03/jelly-v3/motion.mp4) · [Отчёт экспорта](../../../review/CR-03/jelly-v3/pack.json)

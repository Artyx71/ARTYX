# Монолиты WS-03

Шесть авторских каменных плит в метрах Three.js. Каждая имеет собственный контур, углы наклона, асимметричный верхний срез и разломы. Якоря, масштаб блокинга и порядок узлов взяты из `Greybox.tsx` на `37482ca`. Опорная точка узла находится в центре нижнего торца исходного блокинга. Поворот записан в вершины, поэтому группу GLB следует загружать с единичной трансформацией. Имена узлов `WS_Monolith_01`–`WS_Monolith_06` стабильны. Ассет статичный.

Вариант `cleave` сохраняет крупные сколотые грани. `weathered` добавляет более глубокие выемки и дробную кромку. Принят `cleave`. На 25 с он даёт длинную цельную грань слева, на 35 с отделяет сколотую верхушку справа от природной массы, на 45 с оставляет тонкую наклонную плоскость у края. В `weathered` сильнее читается мелкая многогранность, особенно на правой плите в 35 с. [Сравнение 25–45 с](../../../review/WS-03/monoliths/comparison.png)

Геометрия собрана скриптом `build.py`. Три текстуры происходят из принятого в WS-02 набора Rock Surface, Amal Kumar / Poly Haven, CC0-1.0. Альбедо переведено в холодную сланцевую гамму. OpenGL tangent-space normal map сохраняет направление Y. Roughness остаётся данными исходной карты с диапазоном 0.41–0.98 и хранится в зелёном канале metallic-roughness. Metallic равен 0. UV по периметру и высоте с отдельной проекцией торцов, один повтор на 3.8 м. GLB самодостаточен. Три вложенных JPEG 1024×1024, один материал, 6 draw calls. [Источник карт](https://polyhaven.com/a/rock_surface) · [Реестр и контрольные суммы](../SOURCES.json)

## Воспроизведение

Запуск из корня репозитория. Нужны Blender 4.5.3, Node 22 с зависимостями репозитория и Python 3 с Pillow. Бинарный GLB создаётся при каждом запуске `build.py`. Для сравнения `--render compare` снимает оба варианта в ракурсах 25, 35 и 45 с. `--render portrait` снимает принятый вариант в обоих форматах и общий вид шести плит.

```bash
WS_MONOLITH_BLENDER=/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender
WS_MONOLITH_TMP=$(mktemp -d)
WS_MONOLITH_OUT=review/WS-03/monoliths
node --experimental-strip-types art/weight-of-silence/monoliths/sample-camera.mjs "$WS_MONOLITH_TMP/camera.json"
python3 art/weight-of-silence/monoliths/prepare-maps.py \
  review/WS-02/assets/source/rock_surface "$WS_MONOLITH_TMP/maps"
"$WS_MONOLITH_BLENDER" -b -t 3 -noaudio -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/monoliths/build.py -- \
  --maps "$WS_MONOLITH_TMP/maps" --camera "$WS_MONOLITH_TMP/camera.json" \
  --output "$WS_MONOLITH_OUT" --selected cleave --render compare
"$WS_MONOLITH_BLENDER" -b -t 3 -noaudio -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/monoliths/build.py -- \
  --maps "$WS_MONOLITH_TMP/maps" --camera "$WS_MONOLITH_TMP/camera.json" \
  --output "$WS_MONOLITH_OUT" --selected cleave --render portrait
"$WS_MONOLITH_BLENDER" -b -t 2 -noaudio -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/monoliths/verify.py -- \
  "$WS_MONOLITH_OUT/monoliths.glb" "$WS_MONOLITH_TMP/camera.json" \
  "$WS_MONOLITH_OUT/geometry-report.json" "$WS_MONOLITH_OUT/round-trip-report.json"
```

[Итог WS-03 по монолитам](../../../review/WS-03/monoliths/report.md)

## Проверка площадки знака после интеграции

Проверка использует текущую камеру, GLB монолитов и Стража, исходный разлом с инстансами, карты размещения спуска. `mark-relocation.py` подбирает плоские квадраты на треугольниках и проверяет первую встречу луча по сетке 3×3. Кандидаты проходят интервальную выборку 25–36 с. Положение Стража и границы видимости взяты из интегрированной сцены WS-03.

```bash
WS_MONOLITH_TOOLS=/home/artyx/.npm/_npx/d659fe5fabadba55/node_modules
node art/weight-of-silence/monoliths/decode-occluders.mjs "$WS_MONOLITH_TOOLS" "$WS_MONOLITH_TMP/occluders.json"
node art/weight-of-silence/descent/decode.mjs "$WS_MONOLITH_TOOLS" "$WS_MONOLITH_TMP/descent.json"
"$WS_MONOLITH_BLENDER" -b -t 2 -noaudio -Y --factory-startup --python-exit-code 1 \
  -P art/weight-of-silence/monoliths/mark-relocation.py -- \
  "$WS_MONOLITH_TMP/occluders.json" "$WS_MONOLITH_TMP/descent.json" \
  "$WS_MONOLITH_TMP/camera.json" "$WS_MONOLITH_OUT/mark-relocation.json"
```

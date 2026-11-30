# Геометрическая проба горбача и ледника

Проверка использует текущие траектории камеры и горбача, текущие трансформы ледяных массивов и две пропорции экрана. Для горбача берутся выборки деформированной поверхности в 24 фазах Cruise из Blender. Для ледника строится BVH треугольников GLB. Проверка ищет точки внутри льда и ближайшую поверхность в пределах 8 м. Дополнительно измеряет геометрическое перекрытие горбача из эталонной камеры.

Запуск из корня проекта

```sh
studio=review/CR-01/asset-pivot
mkdir -p "$studio/clearance"
node --experimental-strip-types art/cinematic/clearance/route-probes.mjs "$studio/clearance/probes.json"
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 --python-exit-code 1 -P art/cinematic/clearance/ice-route.py -- --ice "$studio/iceberg/iceberg-candidate.glb" --whale "$studio/whale/humpback-studio.blend" --probes "$studio/clearance/probes.json" --output "$studio/clearance/candidate.json"
```

Проба покрывает обе ветки спуска и служит предварительной оценкой. В браузере отдельно проверяются непрерывность движения, всплытие, действующая кожа шейдера и геометрия за пределами льда.

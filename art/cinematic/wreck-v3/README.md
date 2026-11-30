# Трубы и клапаны судна

Металлические компоненты [Modular Pipes](https://polyhaven.com/a/modular_pipes), Kuutti Siitonen, CC0 1.0. Оригинальный BLEND и карты 1K получены из библиотеки издателя. [SHA и инспекция](../../../docs/cinematic/ASSET_SOURCING_ENVIRONMENT.md)

`pipes.py` переносит шесть деталей вдоль переборок. Исходные UV сохранены. Меши подготавливаются в пространстве существующего корабля. Люк, маршрут, корпус, проходы и крепление CRT используются из штатных моделей. Карты выбраны в 512² по размеру деталей в браузере. Промежуточные экспортные шаги воспроизводятся glTF Transform 4.5.0.

```sh
blender -b --python-exit-code 1 -P art/cinematic/wreck-v3/pipes.py
gltf-transform dedup review/CR-03/wreck-v3/ship-pipes.glb review/CR-03/wreck-v3/dedup.glb
gltf-transform resize review/CR-03/wreck-v3/dedup.glb review/CR-03/wreck-v3/resize.glb --width 512 --height 512
gltf-transform webp review/CR-03/wreck-v3/resize.glb review/CR-03/wreck-v3/webp.glb --quality 94
gltf-transform meshopt review/CR-03/wreck-v3/webp.glb review/CR-03/wreck-v3/ship-pipes-meshopt.glb --level medium
```

[Трансформы](../../../review/CR-03/wreck-v3/placements.json)

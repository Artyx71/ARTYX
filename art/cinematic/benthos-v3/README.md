# Музейные колонии

Исходники NMNH Smithsonian Open Access CC0 1.0. Desmophyllum pertusum (Lophelia pertusa) USNM 1071877 и Primnoa resedaeformis USNM 33580. [Карточки, хеши и нейтральные кадры](../../../docs/cinematic/ASSET_SOURCING_FAUNA.md)

`build.py` строит шесть локальных мешей, сохраняет UV и карты музея. У двух форм Desmophyllum изменены размер и размах ветвей. Основания размещены на нуле, для дальних экземпляров подготовлена компактная сетка. ARTYX выбирает форму и детализацию при создании расстановки. Отсечение и течение остаются в runtime. Для живой Primnoa материал получает умеренную тёплую поправку.

```sh
blender -b --python-exit-code 1 -P art/cinematic/benthos-v3/build.py
gltf-transform dedup review/CR-03/benthos-v3/colonies.glb review/CR-03/benthos-v3/dedup.glb
gltf-transform resize review/CR-03/benthos-v3/dedup.glb review/CR-03/benthos-v3/resize.glb --width 1024 --height 1024
gltf-transform webp review/CR-03/benthos-v3/resize.glb review/CR-03/benthos-v3/webp.glb --quality 94
gltf-transform meshopt review/CR-03/benthos-v3/webp.glb review/CR-03/benthos-v3/colonies-meshopt.glb --level medium
```

[Геометрия по узлам](../../../review/CR-03/benthos-v3/geometry.json)

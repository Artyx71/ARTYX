# Разлом CR-03 · фрагменты Mountainside

Три части взяты из физического скана [Mountainside](https://polyhaven.com/a/mountainside), снятого Dario Barresi и обработанного Rico Cilliers. Оригинал Poly Haven под CC0 открыт в Blender 4.5.3 и измерен при [аудите источников](../../../docs/cinematic/ASSET_SOURCING_ENVIRONMENT.md). Применение производных, масштабирование и распространение допускаются. [Условия CC0](https://polyhaven.com/license)

## Посадка

В Blender временно импортируется копия действующего `public/models/rift.glb` с отключённым Meshopt. Этот массив используется для построения BVH. У каждого перенесённого пика сохраняется UV исходного скана. Геометрия ложится на найденную поверхность существующей стены. Нулевой шов и все края внутренних отсечений заглублены в породу на 9,5 см. Максимальный выступ до прижатия края 47,4 см. Жёсткие отрезки через разрывы основания исключены. Сетка маршрута и коллизия берутся из действующей сцены.

| Фрагмент | Реальный диапазон в сцене | Треугольники |
|---|---|---:|
| Нижний левый уступ | x 40,59–44,31 м, глубина 117,20–125,20 м, z −8,93…−2,43 м | 5 680 |
| Левый средний обрыв | x 34,60–40,00 м, глубина 105,10–115,60 м, z −17,72…−10,20 м | 16 061 |
| Правая стенка | x 55,10–57,69 м, глубина 106,00–123,00 м, z −17,60…−12,40 м | 16 066 |

В прогоне камер проверено 902 точки внешнего маршрута, минимальное расстояние от новых фрагментов 14,36 м. Отдельная проверка уже сжатого GLB использует 622 позиции в широкой и портретной пропорциях. Среди них нет добавленных поверхностей в пределах буфера 0,75 м. Оба замера относятся к положению камеры, игровые коллизии и карта берутся из существующего маршрута. [Посадка и клиренс](../../../review/CR-03/rift-v3/placement.json) · [Проверка пакета](../../../review/CR-03/rift-v3/clearance-packed.json)

## Материал и стоимость

В исходном цвете выборочно приглушена зелень мха и лишайника. Цветовой отклик существующего базальта повторён в рендере ARTYX, включая свет `lightRock`. Карта нормалей и шероховатость исходного скана сохранены с уменьшением 1024² до 512². Все три карты уложены в один PBR-материал, геометрия сжата Meshopt. Экспорт содержит три примитива, 37 807 треугольников, 21 269 загружаемых вершин. Вес файла 1,33 МБ. glTF validate вернул ноль ошибок и предупреждений. [Инспекция файла](../../../review/CR-03/rift-v3/validate.log)

В студийной паре камера на 115 м, одинаковый Cycles, без различия в оптике между двумя кадрами. На левой и правой стенах видны локальные сколы. Ручная адаптация длины и высоты участков меняет пропорции исходного скана, сохраняя его неоднородный рельеф. Сравнение карты, светопоглощения, оттенка и стоимости в рабочем браузере относится к общей приёмке CR-03. [До и после](../../../review/CR-03/rift-v3/comparison.jpg) · [Редактируемый исходник локальной студии](../../../review/CR-03/rift-v3/rift-detail-v3-studio.blend)

## Воспроизведение

```sh
rift_stage=review/CR-03/rift-v3
mkdir -p "$rift_stage"
node art/seafloor/rift-remaster/prepare_baseline.mjs "$ARTYX_GLTF_MODULES" public/models/rift.glb "$rift_stage/baseline-plain.glb"
node --experimental-strip-types art/cinematic/clearance/route-probes.mjs "$rift_stage/route-probes.json"
review/CR-03/ice-v3/.venv/bin/python art/cinematic/rift-v3/material.py
blender -b -t 5 --python-exit-code 1 -P art/cinematic/rift-v3/build.py -- --samples 24
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform resize "$rift_stage/rift-detail-plain.glb" "$rift_stage/rift-detail-resized.glb" --width 512 --height 512
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform webp "$rift_stage/rift-detail-resized.glb" "$rift_stage/rift-detail-webp.glb" --lossless true --effort 70
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform meshopt "$rift_stage/rift-detail-webp.glb" "$rift_stage/rift-detail-v3.glb" --level medium --quantize-position 16 --quantize-normal 12 --quantize-texcoord 16
bash scripts/high-fidelity/asset.sh "$rift_stage/rift-detail-v3.glb"
```

Пути исходников Mountainside приведены в параметрах генераторов. `ARTYX_GLTF_MODULES` указывает на каталог `node_modules` c установленным `@gltf-transform/cli` 4.5.0. Подключение нового GLB в `Rift.tsx` относится к локальному preview.

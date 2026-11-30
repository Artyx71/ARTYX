# Студийный горбач CR-01

Новый самостоятельный кандидат использует лицензированный CC0 исходник Grab3D с 4K PBR. Исходная сетка проходит очистку, оси и нейтральная поза приводятся к ARTYX, создаётся Armature с анатомическими весами и независимыми NLA-клипами. Исходник и текстуры сохраняются в редактируемом `.blend`. [Лицензия](LICENSE.md) · [Источники и SHA256](SOURCES.json)

Запуск из корня проекта

```sh
mkdir -p review/CR-01/asset-pivot/whale/source
curl -L --fail https://grab3d.com/dl/humpback-whale/humpback-whale.glb -o review/CR-01/asset-pivot/whale/source/grab3d.glb
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 --python-exit-code 1 -P art/cinematic/whale/build.py
```

Голова смотрит вдоль −X. Blender использует Z-up, штатный Y-up экспорт GLB переводит Z Blender в Y Three.js. Масштаб в метрах, Armature и меш имеют единичный scale. Общая траектория перемещения относится к приложению. Кандидат находится в `review/CR-01/asset-pivot/whale/` до художественной оценки студийных кадров.

Дополнительные воспроизводимые шаги калибруют фактический roughness-канал, убирают связанную металлическость и проверяют реальные деформированные вершины в цикле.

```sh
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 --python-exit-code 1 -P art/cinematic/whale/calibrate.py
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 2 --python-exit-code 1 -P art/cinematic/whale/verify.py
node art/cinematic/whale/pack.mjs /home/artyx/.npm/_npx/d659fe5fabadba55/node_modules review/CR-01/asset-pivot/whale
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 --python-exit-code 1 -P art/cinematic/whale/animate.py
ffmpeg -y -framerate 24 -i review/CR-01/asset-pivot/whale/animation-frames/%04d.png -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart review/CR-01/asset-pivot/whale/swim-cycle.mp4
```

## Манёвры v3

`maneuvers.py` читает проверенный `humpback-studio.blend` CR‑01 и добавляет локальные дорожки поворотов, подъёма, спуска и регулировки плавников. Cruise и Glide сохраняются. В Three.js дорожки смешиваются по изгибу и вертикальной составляющей прежнего мирового пути.

```sh
blender -b --python-exit-code 1 -P art/cinematic/whale/maneuvers.py
node art/cinematic/whale/pack.mjs <node_modules-glTF-Transform> review/CR-03/whale-v3 lod0
```

[Редактируемый Blender и Meshopt](../../../review/CR-03/whale-v3/) · [Плавание в ARTYX](../../../review/CR-03/review-pack/preview/whale-swim.mp4)

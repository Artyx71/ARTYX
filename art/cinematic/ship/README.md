# Студийная проверка судна CR-01

Взята геометрия наружного корпуса ARTYX и аналитический профиль дна действующей сцены. Blender использует те же метры, положение, крен и тангаж. Узлы материалов добавляют потёки вдоль локальной вертикали, отложения в районе швов листов, вариации шероховатости и микронормали. Исходные PBR-карты Poly Haven остаются на своих UV. Тень у киля рассчитал Cycles по геометрии корпуса и дна.

Команды воспроизведения из корня
```sh
ship_dir=review/CR-01/asset-pivot/ship
node art/models/fauna/whale/decode_collision.mjs /home/artyx/.npm/_npx/d659fe5fabadba55/node_modules "$ship_dir/decoded"
node --experimental-strip-types art/cinematic/ship/terrain.mjs "$ship_dir/terrain.json"
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 3 --python-exit-code 1 -P art/cinematic/ship/studio.py -- --model "$ship_dir/decoded/wreck-exterior.glb" --terrain "$ship_dir/terrain.json" --output "$ship_dir/studio"
```

Материалы сравниваются при одной линзе, Cycles CPU 24 samples, 1000×562. В нижнем ракурсе применяется холодный контур и практическая лампа рубки. Точка над дном отдельно проверяется при переводе ракурса в непрерывную браузерную траекторию.

[Сравнительная пара материалов](../../../review/CR-01/asset-pivot/ship/studio/material-comparison.jpg) · [Нижний ракурс](../../../review/CR-01/asset-pivot/ship/studio/near-keel-reveal.png) · [Blender-сцена](../../../review/CR-01/asset-pivot/ship/studio/wreck-studio.blend) · [Манифест](../../../review/CR-01/asset-pivot/ship/studio/manifest.json)

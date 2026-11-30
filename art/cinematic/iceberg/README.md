# Ледник CR-01 · объёмный скульпт и измеренный надводный рельеф

Самостоятельный студийный кандидат создан для проверки исходного ассета до его интеграции в приложение. Форма строится из объёмного поля и выборочных разрушений. Надводный рельеф использует производную фотограмметрии Carlson et al. Подводный объём реконструирован по фотографиям. [Происхождение](PROVENANCE.md) · [Атрибуция CC BY 4.0](LICENSE.md)

Команды выполняются из корня ARTYX. Python-зависимости устанавливаются в отдельное локальное окружение по `requirements.txt`. Для Blender использована версия 4.5.3 LTS, hash 67807e1800cc. Генератор экспортирует метры, Y вверх, identity transform и origin 0. Начальная геометрия использует шаг объёмной решётки 0,27 м. Мелкий рельеф перенесён в 1024² normal/roughness/basecolor карты. Точный результат сохранён в отчёте модели.

```sh
python3 -m venv /tmp/artyx-ice-env
/tmp/artyx-ice-env/bin/pip install -r art/cinematic/iceberg/requirements.txt
mkdir -p review/CR-01/asset-pivot/iceberg/source
curl -L --fail 'https://zenodo.org/records/4309942/files/20180821T1709_mesh.obj?download=1' -o review/CR-01/asset-pivot/iceberg/source/carlson-20180821T1709.obj
/tmp/artyx-ice-env/bin/python art/cinematic/iceberg/scan_height.py
/tmp/artyx-ice-env/bin/python art/cinematic/iceberg/sculpt_field.py
node art/cinematic/iceberg/export.mjs
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/cinematic/iceberg/build_studio.py
node art/cinematic/iceberg/export.mjs --pack
bash scripts/high-fidelity/asset.sh review/CR-01/asset-pivot/iceberg/iceberg-candidate-meshopt.glb
```

Экспорт NodeIO использует имеющийся локальный glTF Transform 4.5.0 и Meshopt pipeline. Путь к установленному CLI указан в `export.mjs`. Он подлежит замене на путь той же установленной версии при воспроизведении на другом компьютере.

Студийные кадры сняты на нейтральном сером фоне при белых площадных источниках, Cycles CPU 64 samples, Standard, без тумана, denoise и compositor. В каждой паре исходный и новый ассеты получают одинаковые материал, положение камеры, масштаб и свет. Крупные планы показывают собственную геометрию промоин и расколов. Браузерная производительность и клиренс требуют интеграции после художественной оценки.

После завершения студийной сборки отдельная команда создаёт архивные LOD1/LOD2 и финальные метаданные. В рабочий runtime эти варианты пока не подключены.

```sh
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/cinematic/iceberg/finalize.py
python3 art/cinematic/iceberg/compose.py
```

Локальная proof-команда воспроизводит крупный план и отдельный задний свет перед решением о новой общей студийной съёмке.

```sh
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/cinematic/iceberg/build_studio.py -- --proof
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/cinematic/iceberg/finalize.py -- --skip-render
/home/artyx/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender -b -t 4 --python-exit-code 1 -P art/cinematic/iceberg/render_overview.py
```

Итоговая геометрия v2 и метаданные сохранены в `review/CR-01/asset-pivot/iceberg/final-manifest.json`. Независимый студийный gate — FAIL. Открыты натуральность нескольких плеч подрезов, разнообразие материала и доказательство внутренней оптики. Кандидат заморожен для оценки владельцем.

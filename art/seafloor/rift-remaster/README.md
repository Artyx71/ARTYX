# Разлом FAUNA-V2

LOD 0 содержит 721 521 треугольник и занимает 2 627 784 байта. Дополнительная геометрия сосредоточена на сколах рёбер, ступенчатых пластах и трещинах кровли. Повторяющаяся мелкая осыпь использует более простые оболочки. Сохранены исходное основание, положения всех экземпляров, материал, три JPEG и 24 UV-семейства. В каждом кадре проверяются границы отдельных экземпляров перед отправкой в GPU. LOD 1 и LOD 2 воспроизводятся по прежним настройкам.

Доказательства находятся в `review/FAUNA-V2/rift-selected/`. Для текущей проверки передавайте этот каталог в команды pack/verify ниже и выбирайте `lod0`. В Blender renderer параметр `--before-model review/HF-06/rift/revision3/staging/rift-lod0.blend` позволяет сопоставить две последовательные версии ремастера при одинаковой камере и свете. Обе версии используют нейтральное освещение без тумана, денойзера и композитинга.

# Геология разлома HF-06

Канонический вход — замороженный `rift.glb` из `277d9bd`, SHA `dab3baf64b42d1ce9d347472692d5976b1761d8c5f1afda93996d9963c77497e`. Его позиции и индексы остаются точными в рабочих LOD 0/1: стыки со сканом, склоном и floorHeight не перемещаются. Существующий `art/seafloor/rift.blend` не перезаписывается. Новый редактируемый источник восстанавливается генератором из frozen GLB без сети и без зависимости от скрытого blend.

Слева созданы связные стратифицированные полки, контрфорсы до массива, реальные объёмные сколы и V-образные щели. На измеренные видимые грани портрета вынесены локальные сколы и осыпь. Дальний план состоит из разнесённых эшелонов стен. Центр и область медузы остаются свободными. Микрофактура наследуется от Rock Face 03, плоские поверхности subdivision не уплотняются.

Восемь форм пластов и восемь форм талуса используют GPU instancing, случайные размещения детерминированы seed 6115001. Пласты разделены на два UV-профиля: wall для height>2м и flat для меньшей высоты. Медианные реальные масштабы в мировой системе — wall(1.8,13,1.65), flat(2.3,1.35,1.07); высота wall ограничена 8м ради ближнего скола4.6м. UV проецируются с учётом соответствующей физической оси. Это сохраняет поверхность, нормали и размещения без нового шейдера. В шести фиксированных пробах анизотропия снижена до1.10–1.57, центральный repeat2.23×2.02м вместо4.01×16.18м.

Рабочий GLB содержит исходный `Fractured_basalt_shelves` и 24 UV-семейства, один общий мокрый материал и те же три JPEG. Runtime должен выводить всё дерево и применять `lightRock` с instanceMatrix ко всем семействам. В рабочей сцене всегда LOD 0, архивы по расстоянию не подключаются.

| Уровень | Треугольники с экземплярами | GLB, байт | gzip, байт |
| --- | ---: | ---: | ---: |
| LOD 0 | 542449 | 2430812 | 2121181 |
| LOD 1 | 186701 | 2257348 | 1966493 |
| LOD 2 | 39915 | 1472416 | 1358973 |

LOD 0 использует 90,41% целевых 600 000. LOD 1 отклоняется от 180 000 на +3,7%, LOD 2 — от 40 000 на −0,2%. Только архивный LOD 2 упрощает исходную фоновую стенку до 8135 треугольников; рабочие уровни сохраняют её исходные 50845. Каждый архив отдельно проверяется на замкнутые авторские оболочки и сохранение маршрута.

## Нормали и упаковка

У всех 16 исходных форм и их 24 UV-вариантов объём положительный, каждое ребро имеет две согласованно ориентированные грани. Сохранена первоначальная триангуляция неплоских полигонов: меняется обход, а не диагональ/поверхность. При исправлении winding UV каждого угла сохранены. Последующая метрическая коррекция касается только UV пластов; UV талуса и фаза покрытия core сохраняются. Разные UV-швы могут переиндексировать вершины: verifier сравнивает oriented triangle multiset по POSITION/NORMAL с cyclic rotations без flip, а не номера вершин между alias. Матрицы и все TRANSLATION/ROTATION/SCALE сопоставляются точно по canonical source names. Нормали пересчитаны наружу с прежним порогом резкости 23°. В каждой версии проверяются ориентация рёбер, наружные нормали и геометрическая точность относительно канонического прототипа.

При упаковке из UV каждого связного индексного островка основания вычитается одинаковый целый offset. REPEAT-фаза и производные сохраняются, затем UV округляются с шагом 1/16384: ошибка максимум 0,03125 texel для 1K. Позиции и индексы основания не переквантуются. UV новых метрических alias также компактно сдвигаются по целому числу повторов с ошибкой≤0.03125texel. Новые формы используют POSITION16/NORMAL12/UV16, затем Meshopt FILTER с OCTAHEDRAL8 нормалями. Измеренная ошибка normals core: средняя 0,3743°, максимум 1,1564°. Индексы, позиции, UV, матрицы и инстансы до/после FILTER проверяются точно; карты не меняются. Визуальное сравнение упаковки выполняется в браузере, сетевые числа учитывают финальный FILTER GLB.

## Восстановление и проверка

Blender 4.5.3 LTS, glTF Transform 4.5.0 из имеющегося offline npm cache, три CPU-потока. Команды запускаются из корня проекта и пишут только review.

```sh
blender_path="$HOME/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender"
gltf_cli="$(npm exec --offline --yes --package=@gltf-transform/cli@4.5.0 -- sh -c 'command -v gltf-transform')"
gltf_modules="$(dirname "$(dirname "$gltf_cli")")"
rift_output=review/HF-06/rift/revision3
rift_baseline=review/HF-06/baseline/models/rift.glb
mkdir -p review/HF-06/baseline/models review/HF-06/rift
reference_commit=277d9bd0d1463b78c68ef28ccc2acb7da09763e9
git show "$reference_commit:public/models/rift.glb" > "$rift_baseline"
node art/seafloor/rift-remaster/prepare_baseline.mjs "$gltf_modules" "$rift_baseline" review/HF-06/rift/foundation.glb
for lod in lod0 lod1 lod2; do
 "$blender_path" -b -t 3 --python-exit-code 23 --python art/seafloor/build_rift.py -- --lod "$lod" --baseline "$rift_baseline" --foundation review/HF-06/rift/foundation.glb --output "$rift_output/staging"
 node art/seafloor/rift-remaster/verify_shells.mjs "$gltf_modules" "$rift_output" "$lod"
done
node art/seafloor/rift-remaster/pack_rift.mjs "$gltf_modules" "$rift_output" "$rift_baseline"
node art/seafloor/rift-remaster/verify_rift.mjs "$gltf_modules" "$rift_output" "$rift_baseline"
node --experimental-strip-types art/seafloor/rift-remaster/verify_clearance.mjs "$gltf_modules" "$rift_baseline" "$rift_output/runtime/rift-lod0.glb" "$rift_output/clearance-lod0.json"
node "$gltf_cli" validate "$rift_output/runtime/rift-lod0.glb"
```

Для точного повторения используй второй независимый output, пересобери LOD 0 и pack с последним аргументом `lod0`, затем сопоставь SHA plain деталей и runtime. `.blend` содержит служебные данные Blender; критерием побайтной воспроизводимости служат GLB, источник проверяется геометрически.

`render_rift.py --shot chip|escarpment|walls --variant before|after --model .../staging/rift-lod0.blend --output .../studio` снимает одинаковые камеры и нейтральный свет. Cycles CPU 48 samples, 1100×760, без тумана, denoiser, compositor и sequencer. Before импортирует декодированное frozen основание; after открывает восстановимый авторский blend. Raw кадры и точный `studio-manifest.json` остаются в review. Три исходных BEFORE переиспользуются с проверкой SHA по `before-reuse.json`; имена и пути конкретных кадров фиксирует манифест. Браузерные W/P кадры, действительные draw calls, сеть и профиль принимает ведущий на замороженном SHA.

[Лицензия и происхождение](LICENSE.md)

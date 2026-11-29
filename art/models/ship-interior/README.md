# Интерьер судна HF-05

Воспроизводимый исходник — `build_interior.py` и исходная редактируемая сцена `art/models/research-vessel.blend`. Blender 4.5.3 LTS, seed 5002, метры и исходная система X/Y-up/Z до преобразования Blender. Новые детали создаются отдельной коллекцией, фоновые оригиналы остаются доступны для редактирования. Все архивные уровни собираются отдельно.

Авторская геометрия формирует фальцы и кромки рам, опоры труб, разъёмные хомуты, кабельные сёдла и скобы, ободки шкал, посадки переключателей, швы корпуса CRT и подвесы ламп. Плотность сетки следует объёму, силуэту и размерам соединений. Повторяемые шайбы, кольца и винты используют общие меши и GPU instancing.

| Уровень | Треугольники с экземплярами | GLB, байт | gzip, байт |
| --- | ---: | ---: | ---: |
| lod0 | 288563 | 1064364 | 487295 |
| lod1 | 84651 | 824176 | 425032 |
| lod2 | 18859 | 620576 | 370812 |

LOD 0 использует 96,19% целевого бюджета 300 000. Архивный LOD 1 — около 80 000 (+5,8%). LOD 2 содержит 18 859: исходная защищённая основа после удаления прежнего обода занимает 16 627 треугольников, поэтому сохраняются стекло, приборы, проход и крепления вместо разрушения контракта ради 15 000. Дальний уровень содержит 1 944 прежних авторских треугольника и новый обод 288 вместо 704 исходных. Рабочая сцена использует исключительно LOD 0 на любой дистанции.

Runtime собирается от frozen базового `wreck-interior.glb`. Единственное исключение исходной геометрии — прежний гранёный обод штурвала. `rim_contract.mjs` изолирует ровно 704 треугольника Nickel по точному расстоянию до тора с порогом 0,25 мм. Они удаляются только из индексов; исходные позиции, нормали и UV сохраняются. В Blender удаляются соответствующие 352 четырёхугольные грани. Новый замкнутый круглый профиль имеет тот же центр `(1.35,1.20,-1.214)`, major `.335` и minor `.029`, материал Nickel и сетку 96×12 / 48×8 / 24×6. Спицы, вал и рукоятка остаются исходными.

Квантование Meshopt 15/12 применяется к новым деталям в отдельном документе. Затем детали добавляются в базу. Исходные сетки сохраняют свои квантованные буферы. Сравниваются все исходные позиции, нормали, UV, индексы за исключением 704 граней обода, матрицы и иерархия, включая безымянные дочерние меши стрелок по устойчивому индексу. Само стекло CRT, его покрытие и исходные три клипа не изменяются. Новые детали используют существующие покрытия и `projectWaterLight` с поддержкой instanceMatrix.

```sh
blender_path="$HOME/.local/share/artyx-tools/blender-4.5.3-linux-x64/blender"
gltf_cli="$(npm exec --offline --yes --package=@gltf-transform/cli@4.5.0 -- sh -c 'command -v gltf-transform')"
gltf_modules="$(dirname "$(dirname "$gltf_cli")")"
interior_output=review/HF-05/interior/revision2
interior_base=review/HF-05/baseline/frozen-0530126/models/wreck-interior.glb
reference_commit=05301260059b72cd54a30aae7b58895d4b7a97c6
reference_dir=review/HF-05/baseline/frozen-0530126
mkdir -p "$reference_dir/models"
git show "$reference_commit:public/models/wreck-interior.glb" > "$interior_base"
git archive "$reference_commit" public/textures/wreck | tar -xf - --strip-components=1 -C "$reference_dir"

if [ ! -f art/models/research-vessel.blend ]; then
 baseline_tree=$(mktemp -d)
 git archive "$reference_commit" art/models | tar -xf - -C "$baseline_tree"
 mkdir -p "$baseline_tree/public/models"
 "$blender_path" -b -t 3 --python-exit-code 23 -P "$baseline_tree/art/models/build_wreck.py"
 cp "$baseline_tree/art/models/research-vessel.blend" art/models/research-vessel.blend
fi

for lod in lod0 lod1 lod2; do
 "$blender_path" -b -t 3 --python-exit-code 23 --python art/models/ship-interior/build_interior.py -- --lod "$lod" --output "$interior_output/staging"
done
node art/models/ship-interior/pack_interior.mjs "$gltf_modules" "$interior_output" "$interior_base"
node art/models/ship-interior/verify_interior.mjs "$gltf_modules" "$interior_output" "$interior_base"
node --experimental-strip-types art/models/ship-interior/verify_clearance.mjs "$gltf_modules" "$interior_base" "$interior_output/runtime/wreck-interior-lod0.glb" "$interior_output/clearance-report.json"
```

Восстановление исходной сцены дополнительно описано в [процессе экстерьера](../ship-remaster/README.md). Исходный генератор запускается в изолированном временном дереве; для подготовки карт требуется Pillow, текущие public и принятый корпус не перезаписываются.

Нейтральные кадры: `render_interior.py --shot corridor|console|crt --variant before|after --model review/HF-05/interior/revision2/staging/interior-lod0.blend --output review/HF-05/interior/revision2/studio`. Одинаковые камеры и три нейтральных AREA-источника, Cycles CPU 48 samples, 1100×760, без тумана, денойзера, композитора и sequencer. Before открывает исходный blend, after — воспроизводимый кандидат.

Фактические размеры, счётчики и SHA фиксируются в `runtime-report.json`, точность базового контракта — `semantic-report.json`, доступность прохода — `clearance-report.json`. Браузерные кадры W/P, фактические draw calls, сеть и профиль проверяет ведущий после интеграции.

[Происхождение и лицензии](LICENSE.md)

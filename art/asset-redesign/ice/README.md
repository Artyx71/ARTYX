# Айсберг, берег и дрейфующие льдины ARTYX

Фотограмметрия Диксон-фьорда задаёт видимые надводные сечения и цвет льда. Эхолот из Сермилика задаёт изменение радиуса под водой. Оболочка связывает два разных природных объекта на существующей ватерлинии художественной сцены. Данные эхолота и фотограмметрии показаны в масштабе ARTYX. Полные исходники доступны у авторов. [Разбор кандидатов и лицензий](../../../docs/asset-redesign/research-ice.md)

## Воспроизведение

Команды запускаются из корня проекта. Для Python нужны NumPy 2.5 и SciPy 1.18, для модели высот также Pillow 13. Растер сегментации извлекает инструмент HDF5 `h5dump`, которому нужно 84 МБ во временном каталоге. Для упаковки используется установленный glTF Transform 4.5.0, путь к `@gltf-transform/cli/package.json` передаётся в `ARTYX_GLTF_TRANSFORM_CLI`.

```sh
ice_work=review/asset-redesign/ice-source
mkdir -p "$ice_work"
curl --fail --location 'https://arcticdata.io/metacat/d1/mn/v2/object/urn%3Auuid%3A8330ab01-9c0f-4e72-932b-a1199a195b70' -o "$ice_work/Multibeam_IcebergB_posz_2017.txt"
curl --fail --location 'https://arcticdata.io/metacat/d1/mn/v2/object/urn%3Auuid%3A0f864ce6-117b-4b62-9e88-12b273e7c53d' -o "$ice_work/B2.gps"
curl --fail --location 'https://zenodo.org/records/4309942/files/20180821T1709_mesh.obj?download=1' -o "$ice_work/carlson-20180821T1709.obj"
curl --fail --location 'https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/32m/34_51/34_51_32m_v4.1_dem.tif' -o "$ice_work/horizon.tif"
curl --fail --location 'https://zenodo.org/api/records/6341621/files/sifloeseg_beaufo_20140428_1_bwt0375e1hs_labeled.mat/content' -o "$ice_work/beaufo-20140428.mat"

python art/asset-redesign/ice/build_shape.py review/CR-03/ice-v3/shape.npz \
  "$ice_work/Multibeam_IcebergB_posz_2017.txt" "$ice_work/B2.gps" "$ice_work/carlson-20180821T1709.obj" "$ice_work/shape"
node art/asset-redesign/ice/pack.mjs public/models/cinematic/iceberg-v3.glb "$ice_work/shape" public/models/asset-redesign/iceberg.glb
python art/asset-redesign/ice/sample_horizon.py "$ice_work/horizon.tif" src/widgets/ocean-experience/scene/environment/arctic-horizon.json
python art/asset-redesign/ice/sample_floes.py "$ice_work/beaufo-20140428.mat" src/widgets/ocean-experience/scene/environment/sea-ice-outlines.json
bash scripts/high-fidelity/asset.sh public/models/asset-redesign/iceberg.glb
```

Оболочка `review/CR-03/ice-v3/shape.npz` воспроизводится генератором V3. Из неё берутся смещение и габарит, переход по ватерлинии, форма кромок в местах слабого покрытия и нижнее замыкание. Три карты исходного V3 используются для мелкого рельефа и шероховатости. Цвет надводной поверхности переходит с трёхмерного скана Carlson. Вершинный альфа-канал хранит нормированную протяжённость сечения для плавного ослабления подсветки. Эффективная толщина оценивается по локальному сечению. [Воспроизведение оболочки V3](../../cinematic/ice-v3/README.md)

| Источник | Контрольная сумма |
| --- | --- |
| Sermilik, Iceberg B, Multibeam | SHA-256 `1a90de8f38d55345aec581e2294ce17e56b467cba288e932b35e9998d68ed629` |
| Sermilik, Iceberg B, GPS2 | SHA-256 `0028276e73c36d10d54c102375f0aa36451830a072467b3bc1b034efb9cdbd52` |
| Dickson Fjord, OBJ | SHA-256 `fd17611ee3e9154a151a10540402a24ab93718a3db101f860dd9a0ff677fabdb` |
| ArcticDEM v4.1, tile 34_51 | SHA-256 `8358b5afd0e6b2428a4dbf8ef0eb5d230d1f2a60368ad35861938632827b723e` |
| MEDEA Beaufort Sea 2014, Lbc | MD5 `f18de8f0c0fbdc1d945956b027f4f71d` |

## Контроль

- Исходный GLB содержит 237 440 треугольников и занимает 3 526 344 байта. Новый GLB содержит 59 584 треугольника и занимает 1 671 572 байта. Три инстанса используют общий материал, общую геометрию и существующие трансформы в мире. Для оптики сохраняется один проход.
- Blender BVH проверил 1 704 положения камеры обеих веток и 1 290 036 выборок поверхности горбача. Наименьший зазор от горбача 3,12 м, пересечений 0. Фаза полного скрытия кита сохранена. Отчёт сохранён в `review/asset-redesign/ice-clearance.json`.
- ArcticDEM пересэмплирован в непрерывную сетку 113×45, 9 856 треугольников. Ширина области 53,76 км, глубина 59,84 км, обе сжаты до размеров декоративного фона.
- Дрейф использует новые формы из шести меток `Lbc`. Число тел, треугольников в одном теле, расчёт погружения и передача волн остаются в прежней архитектуре.

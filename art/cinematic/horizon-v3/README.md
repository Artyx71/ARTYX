# Дальний берег ArcticDEM

Claire Porter et al., [ArcticDEM v4.1](https://doi.org/10.7910/DVN/3VDC4W), Polar Geospatial Center, [CC BY 4.0](https://www.pgc.umn.edu/guides/stereo-derived-elevation-models/pgc-dem-products-arcticdem-rema-and-earthdem/#license-and-usage). Тайловый [GeoTIFF 34_51](https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/32m/34_51/34_51_32m_v4.1_dem.tif) получен через публичный каталог на 30 ноября 2026 года. SHA-256 исходника сохранён вместе с прореженной сеткой.

`sample.py` выбирает участок у Шпицбергена и пересчитывает его в 89×23 высоты. Дистанции и высоты сжаты для прежнего декоративного горизонта ARTYX. Топографическая сетка используется только на надводной сцене и при ватерлинии.

```sh
python3 art/cinematic/horizon-v3/sample.py review/CR-03/horizon-v3/34_51_32m_v4.1_dem.tif src/widgets/ocean-experience/scene/environment/arctic-horizon.json
```

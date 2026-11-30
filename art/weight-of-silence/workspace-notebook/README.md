# Разворот тетради и сквозной знак

Разворот 1600×1080 содержит формулы действующих шейдеров. Генератор читает четыре компоненты `train` из `water/waves.ts` и пару RGB-векторов `cinemaLightExtinction` из `environment/cinematic-water.ts`. Сечение волн рассчитано при z = 0 и t = 4,7 с. График оптики показывает прямое пропускание по длине пути для глубокого набора. Коэффициенты относятся к постановке сцены. Тетрадь и монолит используют один [mark.svg](../../../public/textures/weight-of-silence/mark.svg). Контур соответствует §03.5 мастер-спецификации.

Шрифт Caveat Regular от авторов Caveat и Impallari Type, SIL OFL 1.1. В рабочий файл поставки входит растровый разворот с отрисованным текстом. Шрифт нужен для воспроизведения исходника в студии. На момент проверки истоки закреплены в upstream-коммите `59745e818ef7973e11e70cb1358d0e902b56c5fc`. [Репозиторий автора](https://github.com/googlefonts/caveat/tree/59745e818ef7973e11e70cb1358d0e902b56c5fc) · [Лицензия](https://github.com/googlefonts/caveat/blob/59745e818ef7973e11e70cb1358d0e902b56c5fc/OFL.txt)

## Воспроизведение

Запустить из корня проекта с Pillow и `rsvg-convert`.

```sh
ws_note_dir=review/WS-02/notebook
ws_note_upstream=https://raw.githubusercontent.com/googlefonts/caveat/59745e818ef7973e11e70cb1358d0e902b56c5fc
mkdir -p "$ws_note_dir/source"
curl -fsS "$ws_note_upstream/fonts/ttf/Caveat-Regular.ttf" -o "$ws_note_dir/source/Caveat-Regular.ttf"
curl -fsS "$ws_note_upstream/OFL.txt" -o "$ws_note_dir/source/OFL.txt"
python3 art/weight-of-silence/workspace-notebook/build.py \
  --font "$ws_note_dir/source/Caveat-Regular.ttf" --output "$ws_note_dir/first"
```

Генератор сверяет SHA-256 шрифта, сохраняет хэши источников и реальные параметры графиков в `notebook-manifest.json`. Интеграция проверяется в кадре V12 при постановке рабочего места.

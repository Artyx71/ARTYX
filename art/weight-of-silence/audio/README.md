# Звук нового маршрута

`export.py` проверяет SHA исходников WS-02 и создаёт десять локальных OGG. Реестр `public/audio/weight-of-silence/sources.json` содержит источники, права, обработку и фактические хэши. Файлы уровня лежат в `review/WS-11/exports/`.

Воспроизведение из корня проекта.

```sh
python3 art/weight-of-silence/audio/export.py
node art/weight-of-silence/audio/prepare-smoke.mjs
node art/weight-of-silence/audio/check-cues.mjs
python3 art/weight-of-silence/audio/serve-smoke.py
```

Стенд запускается на `127.0.0.1:43826`. После его старта выполнить в другом терминале.

```sh
node art/weight-of-silence/audio/smoke.mjs
python3 art/weight-of-silence/audio/measure-runtime.py
```

`prepare-smoke.mjs` транспилирует реальные локальные модули Mix и зависимостей без изменений публичного роутинга. HTML стенда копируется из `art/weight-of-silence/audio/smoke.html` в `review/WS-11/`. Проигрывание включается реальным кликом Playwright. Стенд записывает выход общего компрессора в MediaRecorder и stereo PCM через тестовый ScriptProcessor. Test tap принадлежит только стенду. Из PCM создаётся WAV и вычисляются peak/RMS и нулевое центральное окно ватерлинии. FFmpeg измеряет LUFS/LRA/true peak. Большой промежуточный JSON удаляется после преобразования в WAV.

Проверка видимости использует явную подмену document.hidden для вызова реального обработчика. Визуальный маршрут, настоящий уход вкладки и сенсорное управление Music проверяются ведущим при интеграции. Слуховая оценка финальной записи остаётся открытой.

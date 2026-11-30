# Источники звука The Weight of Silence

Проверка WS-02 выполнена 30 ноября 2026 года. Полученные оригиналы, сохранённые страницы, метаданные, фактические хэши и измерения находятся в `review/WS-02/audio/`. Автоматический манифест содержит технические проверки. Владелец предварительно подтвердил переходы и паузу в рабочей пробе, его ответ зафиксирован рядом с хэшем микса в `owner-audition.json`. Выбранные музыкальные источники MU-01, MU-02, MU-05 и Still Water готовы к интеграции. [Сценарий восстановления](../../scripts/weight-of-silence/fetch-audio.py)

## Полученные музыкальные оригиналы

Сайт Kevin MacLeod публикует загрузку MP3 и атрибуцию CC BY 4.0 через страницу произведения и каталог `pieces.json`. Контрольные суммы исходников закреплены в сценарии. Лицензия допускает распространение и адаптацию при сохранении атрибуции, ссылки на условия и указании изменений. Для ARTYX нужны также видимые credits в Music/Settings и общий файл notices при интеграции. [Условия CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

| ID | Название и автор | Файл оригинала | Фактические характеристики |
|---|---|---|---|
| MU-01 | Long Note Three — Kevin MacLeod | `sources/long-note-three.mp3` | 7 808 160 байт, MP3 stereo 44,1 кГц, 192,052 с. |
| MU-02 | Gloom Horizon — Kevin MacLeod | `sources/gloom-horizon.mp3` | 5 118 872 байта, MP3 stereo 44,1 кГц, 127,869 с. |
| MU-05 | Evening Fall (Piano) — Kevin MacLeod | `sources/evening-fall-piano.mp3` | 5 397 796 байт, MP3 stereo 44,1 кГц, 165,072 с. |

| ID | SHA-256 оригинала |
|---|---|
| MU-01 | `e75aba4b754228c059e1f442e5d7c74d89fce876ce84cc0ea51dbfab4f2a9e27` |
| MU-02 | `8d5bb444cd6c4beca20855636b8a708c77e12b49dd13010ff0569de8aa01ecbb` |
| MU-05 | `5195c266275c694f9186dceb23e667c45ed74767d97f6615df01021fed3f048e` |

Оригиналы MU-01 и MU-05 содержат вложенную JPEG-обложку. При подготовке проб выбран только первый аудиопоток и удалены исходные метаданные. Визуальные вложения остаются в рабочем архиве исходников. Финальные runtime-файлы готовятся с теми же явными ограничениями потоков.

Атрибуция исходных записей для дальнейшего credits screen.

- Long Note Three — Kevin MacLeod, incompetech.com, CC BY 4.0. Для пробы выполнены фрагментирование, gain и плавные переходы. [Источник](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100424) · [Лицензия](https://creativecommons.org/licenses/by/4.0/)
- Gloom Horizon — Kevin MacLeod, incompetech.com, CC BY 4.0. Для пробы использован фрагмент 40–88 с с уменьшением уровня и плавными переходами. [Источник](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100813) · [Лицензия](https://creativecommons.org/licenses/by/4.0/)
- Evening Fall (Piano) — Kevin MacLeod, incompetech.com, CC BY 4.0. Для пробы использован фрагмент 0–47 с с уменьшением уровня и плавными переходами. [Источник](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100235) · [Лицензия](https://creativecommons.org/licenses/by/4.0/)

## Проверенные ограничения получения

| ID | Страница и лицензия | Результат |
|---|---|---|
| MU-07 | At Sea — Tommaso Croce, Free Music Archive, CC BY 4.0 | `DOWNLOAD_BLOCKED`. Публичная карточка и условия доступны. Опубликованная ссылка загрузки перенаправляет на форму входа. Для локальной пробы подготовлен собственный электронный кандидат. |
| SFX-01 | Underwater Ambience.wav — Tim_Verberne, CC0 1.0 | `DOWNLOAD_BLOCKED`. Карточка требует вход для скачивания оригинала. |
| SFX-04 | water drops in cave.wav — banasz, CC0 1.0 | `DOWNLOAD_BLOCKED`. Карточка требует вход для скачивания оригинала. |

Факт требований входа сохранён в страницах `metadata/fma-at-sea-delivery.html`, `metadata/freesound-underwater.html` и `metadata/freesound-drips.html`. FMA-карточка и её download overlay подтверждают автора и CC BY 4.0. Freesound-карточки подтверждают CC0. Прямые CDN-превью этих кандидатов не использованы. [At Sea](https://freemusicarchive.org/music/Dilating_Times/single/at-sea-1/) · [Tim_Verberne](https://freesound.org/people/Tim_Verberne/sounds/482167/) · [banasz](https://freesound.org/people/banasz/sounds/583804/)

## Собственные исходники

Все исходники этой группы созданы детерминированным кодом ARTYX без сторонних семплов. Владелец одобрил пять эффектов по 20-секундной пробе для первого монтажа в сцене. Ответ и SHA-256 пробы сохранены в `owner-audition.json`. Финальные экспорты получат отдельные хэши, длительность и путь поставки после монтажа WS-11. Условия существующего кода и собственных материалов проекта сохраняются. [Проба эффектов](../../review/WS-02/audio/preview/sfx-audition.ogg)

| ID | Рабочий файл | Длина | SHA-256 |
|---|---|---:|---|
| ORIGINAL-NOSTALGIC-ELECTRONIC | `sources/artyx-nostalgic-electronic.wav` | 96 с | `a6556568ca22cc20804a331d89a6bae02f2c08db75dc326ebd350fdc86454cb4` |
| ORIGINAL-WATER-BED | `sources/artyx-water-bed.wav` | 45 с | `8818dc0663fa904601b9df02b6349a080ebd0b1ca017b33cad0dd8a8cc3eade3` |
| ORIGINAL-CAVE-DRIPS | `sources/artyx-cave-drips.wav` | 12 с | `f5bf4315a25de8d7f126f12bf5ccbdc290eef728c916243989ac35a504c7bece` |
| ORIGINAL-UNKNOWN | `sources/artyx-unknown.wav` | 9 с | `6332895389284bca9676ac150c488b68b3fd8a009d9d40219c2a0d29ffe3c71d` |
| ORIGINAL-DISSOLVE | `sources/artyx-dissolve.wav` | 2,5 с | `964ca4a1176c9ce4f035f4ef41b82edc6bb575831e9cad99e0816351c6225d26` |
| ORIGINAL-UI-CLICK | `sources/artyx-ui-click.wav` | 0,12 с | `c95bafde994bd44c6d85eabde444f949df67d9dd4ad919b5a1b5e8f3efc9c115` |

Все WAV имеют 24 кГц, stereo, PCM 16 bit. Рецепт, seed, размеры и ffprobe каждого файла находятся в `manifest.json`. Полная проба использует три лицензированные записи и оригинальный Still Water. Изменения и таймкоды монтажа описаны в [SOUND_BIBLE](SOUND_BIBLE.md#полученная-проба).

## Технические уровни

Измерено декодированием FFmpeg с фильтром `ebur128=peak=true`. Значения относятся к файлам до браузерной пространственной обработки. Краткий UI-click слишком короток для содержательной интегральной оценки EBU R128.

| Файл | Integrated, LUFS | LRA, LU | True peak, dBFS по FFmpeg |
|---|---:|---:|---:|
| MU-01 | −24,4 | 20,6 | −0,2 |
| MU-02 | −16,5 | 10,7 | −0,1 |
| MU-05 | −18,4 | 12,6 | −2,2 |
| Still Water | −36,2 | 2,5 | −26,4 |
| Water bed | −33,7 | 0,4 | −21,1 |
| Cave drips | −36,9 | 1,0 | −24,9 |
| Unknown | −32,7 | 6,6 | −25,5 |
| Dissolve | −38,1 | 0,0 | −31,3 |
| UI-click | — | — | −31,3 |
| Общая музыкальная проба | −31,7 | 21,1 | −12,6 |

Уровни помогают воспроизвести монтаж и проверить запас до цифрового пика. Комфорт громкости, уместность перкуссии MU-02, тембровая связность переходов и пространственная читаемость проверяются при прослушивании сцены на WS-11. Runtime path и статус `INTEGRATED` назначаются после проверки браузерной поставки.

Декодирование семисекундного центрального участка тишины 168–175 с дало 336 000 stereo-компонент с нулевыми peak и RMS. Результат и хэш общей записи сохранены в `preview/silence-check.json`. Короткие пробы и общая запись содержат только аудиопоток.

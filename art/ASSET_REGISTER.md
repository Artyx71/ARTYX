# Реестр ассетов ARTYX

Все визуальные и звуковые ресурсы созданы для проекта 28.11.2026. Внешних моделей, семплов и файлов шрифтов в поставке нет. Интерфейс использует системные Arial и monospace.

| ID | Автор и исходник | Экспорт и использование |
|---|---|---|
| Полярный лёд | ARTYX, `scene/environment/build_iceberg.py` в океанском виджете | `public/models/iceberg.glb`, метры, обе стороны ватерлинии |
| Вода и небо | ARTYX, `scene/water`, `scene/environment` | Шейдеры WebGL, уровни desktop и balanced |
| Судно и рубка | ARTYX, [реестр судна](models/REGISTER.md) | Две части с общим origin |
| Животные | ARTYX, `scene/creatures/` и `art/models/fauna/` | Генерация мешей, скелет и анимация в сцене |
| Музыка | ARTYX, [генератор](audio/generate.py), Python и ffmpeg | Три синхронные оригинальные 18-секундные петли Ogg Vorbis, без атрибуции третьим лицам |
| Среда и события | ARTYX, `audio/Mix.ts` | Синтез Web Audio на устройстве, без семплов |
| Постеры | ARTYX, [захват сцены](../scripts/capture.mjs) с флагом `--posters` | Десять кадров собственной сцены для загрузки, reduced motion и отказа WebGL |

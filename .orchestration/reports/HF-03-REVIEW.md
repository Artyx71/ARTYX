# HF-03 · Независимая приёмка

**Итог HF-03 — PASS на `a5d3f6644c156db7f5a4af89831bbbe723fdcc3f`, production Build ID `1YQf6x10SBt0x6cjDCpeW`.** Закрыты проверка стыка, production gate и пороги исходной матрицы на контрольном прогоне.

Сравниваемые SHA: принятая HF-02 `a1aab4ef416f0da21919a1eddffed0354144fc26`, интегрированный кандидат `52a837aef5a90600c2b0bafe477bb9d7be3750c5` и эталон HF-00 `594951c8d8dee79f9c597cb73e3f951c86d2079e`.

**FAIL на `52a837a`.** Видимый скачок передней волны и янтарного отражения в обоих форматах при совпадении перехода с границей петли. Остановка по визуальному критерию HF-03.

## Область и ассеты

- Задачи 001, 003 и 004 меняют три GLB и их инструменты подготовки. Задача 002 меняет `Surface.tsx`, `Water.tsx`, `Environment.tsx` и `buoy/light.ts`. В diff также есть записи ведущего, приёмка HF-02 и изменение выбора последнего checkpoint. Проверены назначенные пути, `git diff --check` и отсутствие изменений клипов, постеров, карты, маршрутов и контактов относительно HF-00. Renderer и точки входа в обе ветки сохранены.
- Независимый разбор GLB из Git подтвердил совпадение кандидатов с локальными public и с SHA из артефактов Blender. Буй — 574 496 Б, 18 408 треугольников и 7 примитивов. Клетка, линза, transforms и габариты сохранены, basecolor и normal совпадают побайтово, добавлена отдельная UV шероховатости. Ледник — 524 956 Б, 29 116 треугольников и один примитив, исходные индексы, Y и полоса ватерлинии. Объём локально уменьшен, ориентация граней сохранена. Уступ — 1 080 392 Б, 9 000 треугольников и один примитив, исходные bounds, индексы, UV и три JPEG. [Разбор Git-блобов](../../review/HF-03/reviewer/glb-git-contract.txt) · [Контракт буя](../../review/HF-03/buoy/public-contract.json) · [Контракт льда](../../review/HF-03/ice/comparison.json) · [Контракт уступа](../../review/HF-03/shelf/semantic-report.json)
- Повторные `inspect` и `validate` завершились с кодом 0 для каждого файла. У буя и уступа по одному прежнему предупреждению о генерации tangent space, у ледника предупреждений нет. Зафиксированные сборки и повторы Blender 4.5.3 подтверждают воспроизводимость. В ледниковой пробе лучи и winding не выявили пересечений в выборке. Минимальная дистанция до камеры ≈29,95 м, до вершин деформированного горбача в проверенных фазах ≈4,24 м. [Буй](../../review/HF-03/reviewer/amber-buoy-inspect-validate.txt) · [Лёд](../../review/HF-03/reviewer/iceberg-inspect-validate.txt) · [Уступ](../../review/HF-03/reviewer/coastal-shelf-inspect-validate.txt) · [Дистанции](../../review/HF-03/ice/clearance.json)
- Буй и геометрия льда — ARTYX. Уступ основан на исходном фотоскане Rob Tuytel и Rico Cilliers. У материала льда сохранены Snow 02 Rob Tuytel и Marble Cliff 03 Amal Kumar. Авторство и CC0 сверены по карточкам Poly Haven. Независимо проверены пять размеров и MD5 исходников уступа, а также SHA-256 архива. [Реестр](../../art/ASSET_REGISTER.md) · [Прибрежный скан](https://polyhaven.com/a/coast_land_rocks_02) · [Snow 02](https://polyhaven.com/a/snow_02) · [Marble Cliff 03](https://polyhaven.com/a/marble_cliff_03) · [CC0 Poly Haven](https://polyhaven.com/license) · [Проверка входов](../../review/HF-03/reviewer/static-evidence.txt)

## Контрольные кадры

- Сопоставлены 18 пар фиксированных кадров с одинаковыми позами, глубиной, временем симуляции, ориентацией, размером буфера и DPR. Глава 01. У W112 и P108 корпус, клетка, горизонт и передний гребень совпадают по ориентирам. Уточнение материала и шайб наиболее читаемо в студийном свете. В ROI среднее L исходного MP4 и кандидата различается на +0,250 W и −0,146 P против +2,891 и +2,454 на HF-02. Это замер двух конкретных фаз до поворота. [Стык](../../review/HF-03/reviewer/loader-key-pairs.jpg) · [Детали материалов](../../review/HF-03/reviewer/material-details.jpg) · [Отдельная замена GLB буя](../../review/HF-03/buoy-compare/detail-contact.jpg)
- Главы 02–04. В обеих ориентациях сохранены силуэт массива и читаемость заголовка. Срез между `0.800b` и `1.180b` узнаётся по выступу над полосой воды и вертикальному разлому под ней. В `1.480b` добавка света читается на ближней горизонтальной слоистости W, слабее в кадрировании P. Дальний массив и открытая вода сохраняют свои планы. [Итоговые пары](../../review/HF-03/candidate-fixed/environment-contact.jpg) · [Отдельная замена GLB](../../review/HF-03/ice-compare/ice-contact.jpg) · [Геометрия льда](../../review/HF-03/ice/geometry-before-after.jpg)
- Главы 13–14. На `7.000e` кран, рейлинг и тёплый ориентир отделены от среды. В `8.000e` корпус уходит вверх, ближний скальный край остаётся тёмным, просвет к разлому открыт. Изменение кромок заметнее в студийном сравнении, в портрете эффект на уступе слабый. На участке S9 → S11, 70,103–76,529 с W и 69,160–75,579 с P, каменные слои последовательно выходят на передний план, у S11 читаются световая полоса и ближняя медуза. [Пары уступа](../../review/HF-03/shelf-compare/shelf-contact.jpg) · [Кадры 13–14 W](../../review/HF-03/reviewer/52a-wide-rift.jpg) · [Кадры 13–14 P](../../review/HF-03/reviewer/52a-tall-rift.jpg)

## Инженерные проверки на 52a837a

- `bash scripts/high-fidelity/gate.sh` завершился с кодом 0 на production Build ID `HQBtXp7vXvI2r2pCxbw1L`. `npm run check` подтвердил типы, статический анализ и 11 тестов чистой логики. Затем прошли `npm run build` и 14 E2E. Среди покрытых сценариев обе ветки и оба всплытия без сети в W/P, повтор, CRT и контакты, клавиатура, лёгкий режим при отказах, reduced motion, resize ватерлинии, движение волн в S0 и работа звука по жесту. [Метаданные](../../review/HF-03/gate/candidate-metadata.txt) · [Полный журнал](../../review/HF-03/gate/candidate.log)
- Матченный `profile` завершён на двух SHA. Проверены все 24 позиции, одинаковые DPR и framebuffer, Chromium 158.0.8127.88, Intel/Mesa/ANGLE. Счётчики calls и треугольников идентичны по позициям. Раздельные CPU thread, CPU submit и GPU p50/p95 и количество выборок сохранены. Хвост GPU местами изменился в обе стороны. Например, W S3 p95 11,22 → 16,65 мс, P S11 9,07 → 13,54 мс, P S10 17,84 → 9,12 мс. Температура начала W 55 → 62 °C, по 1 трёхсекундному окну. На обоих SHA журнал содержит прежнее предупреждение `THREE.Clock`. [Сводка](../../review/HF-03/reviewer/profile-52a.txt) · [HF-02, W](../../review/HF-03/perf-baseline/data/desktop-profile.json) · [HF-02, P](../../review/HF-03/perf-baseline/data/portrait-profile.json) · [52a, W](../../review/HF-03/perf-candidate/data/desktop-profile.json) · [52a, P](../../review/HF-03/perf-candidate/data/portrait-profile.json)
- Статика runtime подтверждает прежний основной рендерер и существующий offscreen проход отражения. Новый Fresnel, ширина кромки по производной экрана и ограничения луча работают в одном материале. Ветвление ледникового света исключено из `MIRRORED_ICE`, седимент ограничен ближними гранями при глубине камеры 61–96 м. У буя изменена только энергия отражённого света на гребнях. Новый `requestVideoFrameCallback` синхронизирует часы с кадром композитора, fallback использует `currentTime`. `emptied` и `seeking` сбрасывают отметку, cleanup отменяет последний запрос и слушатели. На 52a описание в `art/buoy/README.md` упоминает только `currentTime`.

## Динамика и замечания

Записи W/P завершились с кодом 0 и пустыми списками браузерных ошибок. Стык и поворот W 28,895–31,297 с при `videoTime=4.4465`, P 27,883–30,286 с при `videoTime=3.918`. Последовательность `S0 → S1 → S2` W 31,297–37,335 с, P 30,286–36,329 с. В обоих форматах проверены горизонт, выход буя влево, раскрытие льда и сохранение крупного среза на ватерлинии. [Метки W](../../review/HF-03/voyage-final/wide/timeline.json) · [Метки P](../../review/HF-03/voyage-final/tall/timeline.json) · [W стык](../../review/HF-03/reviewer/52a-wide-handoff.jpg) · [P стык](../../review/HF-03/reviewer/52a-tall-handoff.jpg) · [W ватерлиния](../../review/HF-03/reviewer/52a-wide-waterline.jpg) · [P ватерлиния](../../review/HF-03/reviewer/52a-tall-waterline.jpg)

### HF-03-R1 · Средняя, блокирует фазу

- **Finding.** Если CSS-переход буя начинается в конце исходной петли длиной 11,75 с, видимая вода и блик скачком переходят с последних кадров на первые. Фаза волны меняется при неизменной фазе камеры. Это нарушает критерий главы 01 и условие остановки HF-03.
- **Evidence.** На обычной production-сборке тестовый wrapper один раз установил `video.currentTime=11.5` при последнем GPU fence и отдал настоящий сигнал после подтверждённого кадра хвоста. Поворот начался при `mediaTime=11.541667` в обеих ориентациях. На +227 мс живые часы воды за один кадр перешли примерно с 12,175 на 0,450 с. В композитных кадрах +257 → +274 мс ближний гребень резко перекрывает другую долю корпуса, янтарный след смещается при неизменном горизонте. Средняя попиксельная разница L в выбранном ROI 13,26 W и 14,49 P, до события максимум 6,26 в том же окне. `exit 0` у команды означает, что тест успешно довёл браузер до нужного случая и записал кадры. [Кадры W](../../review/HF-03/reviewer/seam-52a-wide-adjacent.jpg) · [Кадры P](../../review/HF-03/reviewer/seam-52a-tall-adjacent.jpg) · [Метрики](../../review/HF-03/reviewer/seam-52a-adjacent.txt) · [Журнал W](../../review/HF-03/reviewer/seam-52a/wide-tail/result.json) · [Журнал P](../../review/HF-03/reviewer/seam-52a/tall-tail/result.json)
- **Affected paths.** `src/widgets/ocean-experience/scene/Surface.tsx` и связанный старт поворота в `src/widgets/ocean-experience/Ocean.tsx`.
- **Required correction.** Дать перекрытию 350 мс целиком пройти на согласованной фазе видео и живой воды, включая случай готовности в последних кадрах петли и непосредственно перед смешиваемым хвостом. Повторить целевую и обычную запись W/P на исправленном SHA и подтвердить cold start, отсутствие скачка, работающий fallback и освобождение callback.

### HF-03-R2 · Низкая

- **Finding и affected path.** В `art/buoy/README.md` описан только `video.currentTime` как источник фазы в начале поворота.
- **Evidence.** На 52a основная метка приходит из `requestVideoFrameCallback.mediaTime`, а `video.currentTime` используется при отсутствии метки. [Описание](../../art/buoy/README.md) · [Реализация](../../src/widgets/ocean-experience/scene/Surface.tsx)
- **Required correction.** Описать фактическую фазу стыка и fallback после исправления HF-03-R1.

## Команды и остаток

| Команда или проверка | Статус |
|---|---|
| `python3 scripts/high-fidelity/state.py status`, `git status --short`, `git rev-parse HEAD`, `git diff --check a1aab4ef 52a837a` | Exit 0 |
| Проверка Python Git GLB, кадров, ROI и хэшей архива | Exit 0. Первая попытка разбора считала имя меша обязательным, повтор учитывает допустимый безымянный меш льда. [GLB](../../review/HF-03/reviewer/glb-git-contract.txt) · [Фикстуры и хэши](../../review/HF-03/reviewer/static-evidence.txt) |
| `gltf-transform inspect`, `gltf-transform validate` для 3 GLB | Exit 0 для каждого |
| `bash scripts/high-fidelity/gate.sh`, `profile-scenes.mjs profile` W/P, `baseline-voyage.mjs` W/P | Exit 0 на 52a |
| `python3 review/HF-03/reviewer/performance-audit.py profile ...`, `python3 review/HF-03/reviewer/voyage-review.py ...` | Exit 0 |
| `node --check review/HF-03/reviewer/loader-seam.mjs` | Exit 0 |
| `node review/HF-03/reviewer/loader-seam.mjs http://127.0.0.1:4185/ review/HF-03/reviewer/seam-52a HQBtXp7vXvI2r2pCxbw1L 52a837aef5a90600c2b0bafe477bb9d7be3750c5 tail` | Exit 0, зарегистрирован скачок. [Журнал](../../review/HF-03/reviewer/seam-52a.log) |
| `baseline` по пределам rAF, тёплого старта, передачи и повторных выходов | Требуется на исправленном SHA. Данные `profile` не закрывают два штатных окна и rAF обоих всплытий. |

## Повторная приёмка · 700e056

Кандидат `700e056029e8c0386cf0f5a437726150bc7b714e`, production Build ID `e0SQdfaO1RAODfP8LqIES`. В diff относительно 52a три файла. В `Surface.tsx` проверяется остаток немикшированной части клипа с запасом 350 мс и один кадр, в `Ocean.tsx` ожидание ограничено 1100 мс и прямая ссылка сохраняет быстрый старт главы, в `art/buoy/README.md` описаны фактический источник фазы и fallback. SHA моделей, шейдеров, CSS и медиа прежние. Оба MP4 действительно содержат по 282 кадра с частотой 24 кадра/с и длиной 11,75 с. `git diff --check 52a837a 700e056`, `ffprobe` для обоих MP4 и `node --check review/HF-03/reviewer/loader-seam.mjs` завершились с кодом 0.

Штатный gate на 700e056 завершился с кодом 0. Типы, статический анализ, 11 чистых тестов, production build и 14/14 E2E прошли, включая прямой переход к ватерлинии и resize. [Метаданные](../../review/HF-03/gate/candidate-v2-metadata.txt) · [Журнал](../../review/HF-03/gate/candidate-v2.log)

**FAIL на `700e056`.** Начало поворота может опередить первый кадр новой петли. Сброс, который на 52a происходил в середине перекрытия, зафиксирован в первом интервале поворота W tail. Из пяти целевых проверок W pre-tail и P cap прошли, W tail, P tail и P pre-tail выявили гонку. [Сводка](../../review/HF-03/reviewer/compare-700e/summary.txt) · [Лог exit 1](../../review/HF-03/reviewer/seam-700e.log)

### HF-03-R3 · Средняя, блокирует фазу

- **Finding.** При перезапуске MP4 `currentTime` уже возвращается к нулю, последний кадр композитора ещё относится к хвосту, а `seeking` очищает значение `filmFrame`. `canStartTurn()` в этом промежутке использует fallback и разрешает fade. Это нарушает согласование фазы на входе в перекрытие.
- **Evidence.** В трёх прогонах `turn` зарегистрирован при `currentTime=0` и последнем `mediaTime=11.708333`. В W tail первый интервал внутри `turn` содержит шаг живой воды 12,191633 → 0,4618 с (−11,729833 с), P tail и P pre-tail зарегистрировали старую метку на начале до первого кадра пробы. Попытка W pre-tail при подтверждённом `mediaTime=0` прошла без обратного шага. На всех прогонах один renderer и один canvas, callback отменён через 379–397 мс после сигнала поворота, после отмены число вызовов не увеличивалось и ошибок страницы нет. В кап-пробе с `playbackRate=.125` turn начался через 1100,5 мс от первого основного draw без сброса фазы. [Журнал W tail](../../review/HF-03/reviewer/seam-700e/wide-tail/result.json) · [Журнал P pre-tail](../../review/HF-03/reviewer/seam-700e/tall-pre-tail/result.json) · [Предел ожидания](../../review/HF-03/reviewer/seam-700e/tall-cap/result.json) · [Сравнение W](../../review/HF-03/reviewer/compare-700e/wide-tail-comparison.jpg) · [Сравнение P](../../review/HF-03/reviewer/compare-700e/tall-tail-comparison.jpg)
- **Affected path.** `src/widgets/ocean-experience/scene/Surface.tsx`, `canStartTurn()` и сброс метки `seeking`.
- **Required correction.** При активной подписке rVFC после сброса ждать подтверждённую фазу текущего клипа, пока не сработает ограничение ожидания. Проверить обе вынужденные позиции W/P, cap и штатные условия. Документация источника фазы в 700e исправлена, HF-03-R2 закрыт.

## Повторная приёмка · 645c22f

**FAIL на `645c22f26ab269aa76b959d1e11e8d0f458b0be4`**, production Build ID `hvSzVWZqVbFEeRVRgp-SL`. Добавлено ожидание нового кадра при активной подписке. Ветвь `readyState < HAVE_CURRENT_DATA` проверяется раньше и может разрешить поворот до вновь добавленного guard. Это оставляет HF-03-R3 открытым. Во всех четырёх сценариях при фазе хвоста либо непосредственно перед ним `turn` снова начался при `currentTime=0`, `mediaTime=11.708333`. В трёх случаях следующий интервал содержит обратный шаг −11,7413…−11,7417 с. P cap прошёл при 1118,5 мс от первого основного draw и стабильной фазе после запуска. У всех пяти по одному canvas и renderer. Требуется задерживать старт при уже показанном видео до восстановления готовности данных и подтверждения кадра либо до ограниченного ожидания, затем повторить W/P. Штатный `natural` для этой сборки пропущен по условию запуска после целевого PASS. `git diff --check 700e056 645c22f` — exit 0, повторная проба `loader-seam.mjs … regressions` — exit 1. [Область](../../review/HF-03/reviewer/645c-scope.txt) · [Лог](../../review/HF-03/reviewer/seam-645c.log) · [Фазы и кадры](../../review/HF-03/reviewer/compare-645c/summary.txt)

## Повторная приёмка · a5d3f66

**PASS по стыку.** Целевые пробы и штатный переход подтверждены на принимаемой сборке.

Кандидат `a5d3f6644c156db7f5a4af89831bbbe723fdcc3f`, production Build ID `1YQf6x10SBt0x6cjDCpeW` у пробы. Diff от 645c ограничен условиями готовности уже видимого клипа. `git diff --check 645c22f a5d3f66` — exit 0. [Сборка](../../review/HF-03/gate/seam-v4/build.log) · [Исходник](../../src/widgets/ocean-experience/scene/Surface.tsx)

Целевые сценарии `loader-seam.mjs … regressions` прошли 5/5, exit 0. В W tail зафиксированы два кадра в `materials` при `readyState=1`, `seeking=true`, `currentTime=0` и старом `mediaTime=11.708333`. Поворот начался после подтверждённой фазы 0, при `readyState=4` и `seeking=false`. Во всех четырёх W/P случаях после сигнала поворота время воды монотонно в измеренных первых 400 мс, по 24 основным кадрам. Предел cap с замедленным клипом P сработал через 1106,5 мс от первого основного draw. Один canvas и renderer, после отмены callback счётчик вызовов оставался прежним, журнал ошибок пуст. [Проба W tail](../../review/HF-03/reviewer/seam-a5d3/wide-tail/result.json) · [Лог](../../review/HF-03/reviewer/seam-a5d3.log) · [Сводка](../../review/HF-03/reviewer/compare-a5d3/summary.txt)

| Сценарий | `mediaTime` при последнем GPU fence, с | `mediaTime` при повороте, с | От первого основного draw до поворота, мс |
|---|---:|---:|---:|
| W tail | 11,500 | 0,000 | 253,7 |
| W pre-tail | 11,125 | 0,042 | 668,3 |
| P tail | 11,500 | 0,000 | 237,8 |
| P pre-tail | 11,125 | 0,042 | 687,0 |
| P cap, скорость 0,125 | 11,500 | 11,625 | 1106,5 |

На W/P сопоставлены композитные кадры со стыком 52a. На a5d3f66 ближний гребень сразу сохраняет положение относительно корпуса, пятно фонаря движется по его ряби, горизонт стабилен. Заметный скачок между +257 и +274 мс исчез в обеих ориентациях. Проверки HF-03-R1 и HF-03-R3 на целевых случаях пройдены. [Сравнение W](../../review/HF-03/reviewer/compare-a5d3/wide-tail-comparison.jpg) · [Сравнение P](../../review/HF-03/reviewer/compare-a5d3/tall-tail-comparison.jpg) · [Перед хвостом W](../../review/HF-03/reviewer/compare-a5d3/wide-pre-tail-comparison.jpg) · [Перед хвостом P](../../review/HF-03/reviewer/compare-a5d3/tall-pre-tail-comparison.jpg)

Штатная проба `loader-seam.mjs … natural` прошла W/P, exit 0. Поворот начался при `mediaTime=7.625` W и `7.375` P. В обоих окнах ноль обратных шагов по 24 основным кадрам, rVFC остановлен через 372 и 395 мс, ошибок страницы нет. На композитных кадрах корпус открывается по мере движения одного гребня, янтарный блик меняется вместе с рябью. [Штатный W](../../review/HF-03/reviewer/compare-a5d3/wide-natural-comparison.jpg) · [Штатный P](../../review/HF-03/reviewer/compare-a5d3/tall-natural-comparison.jpg) · [Команды и статусы](../../review/HF-03/reviewer/seam-a5d3-status.txt) · [Журнал](../../review/HF-03/reviewer/seam-a5d3-natural.log)

Изоляция целевого прогона. Команды `node review/HF-03/reviewer/loader-seam.mjs http://127.0.0.1:4185/ review/HF-03/reviewer/seam-a5d3 1YQf6x10SBt0x6cjDCpeW a5d3f6644c156db7f5a4af89831bbbe723fdcc3f regressions` и `node review/HF-03/reviewer/loader-seam.mjs http://127.0.0.1:4185/ review/HF-03/reviewer/seam-a5d3-natural 1YQf6x10SBt0x6cjDCpeW a5d3f6644c156db7f5a4af89831bbbe723fdcc3f natural` выполнены последовательно при доступном GPU. Build ID сверялся с HTTP HTML. Для W viewport 960×540, P 390×844, DPR 1. Стартовые ограничители производительности проверяются на отдельном прогоне без записи.

### Production gate и производительность

`npm run check` завершился успешно, 11/11 тестов, типы и статический анализ пройдены. `npm run build` завершился с кодом 0 на `a5d3f664…`; штатный `npm run test:e2e` использовал Build ID `1YQf6x10SBt0x6cjDCpeW` и завершился с кодом 0, 14/14. Обе ветки, 49/115 м, оба выхода offline и повторный вход проверены в двух форматах. Проверены resize ватерлинии, клавиатура, проекты, контакты, звук по жесту, отказ ресурса/контекста, отсутствие WebGL и reduced motion. На SHA журнала `a93c7ff` исполняемые входы совпадают с `a5d3f66`. `git diff --check a1aab4ef a5d3f66` — exit 0. [Проверки исходников](../../review/HF-03/gate/seam-v4/check.log) · [Сборка](../../review/HF-03/gate/seam-v4/build.log) · [Привязка E2E](../../review/HF-03/gate/candidate-v4-metadata.txt) · [Журнал E2E](../../review/HF-03/gate/candidate-v4.log)

Первый нетрассируемый прогон a5d3 завершился с выходом за предел p95 на части поз W/P. В этой серии наблюдалось переключение с разряда на зарядку при 5–6% батареи. Сохранены исходные значения, включая 33,4 мс на S0 и 83,2 мс на S6 в W. Причина первоначального отклонения отдельно не установлена. [Аудит отклонения](../../review/HF-03/reviewer/performance-noise-audit.md) · [Первый пересчёт](../../review/HF-03/reviewer/a5d3-original-thresholds.txt)

Повтор `baseline` на том же SHA и Build ID прошёл исходные пороги. От начала до конца зафиксированы AC=1 и профиль `performance`, заряд 11–13%. Chromium 158.0.8127.88, Intel ADL GT2 / Mesa 26.2.5, desktop 1280×720 и balanced 390×844, DPR браузера и буфера 1. Независимый пересчёт первичных JSON дал exit 0 на обеих ориентациях. [Контроль питания](../../review/HF-03/perf-controlled-candidate-baseline/power-and-build.txt) · [W raw](../../review/HF-03/perf-controlled-candidate-baseline/data/desktop-baseline.json) · [P raw](../../review/HF-03/perf-controlled-candidate-baseline/data/portrait-baseline.json) · [Независимый пересчёт](../../review/HF-03/reviewer/a5d3-controlled-thresholds.txt)

| Метрика | W desktop | P balanced |
|---|---:|---:|
| Худший p95 rAF и renderer, S0–S11 | 16,8 мс | 16,8 мс |
| Всплытие из рубки / разлома, p95 | 16,8 / 16,7 мс | 16,7 / 16,7 мс |
| Оба окна ватерлинии, худший p95 | 16,7 мс | 16,7 мс |
| Холодный старт / тёплый reload | 20,114 / 6,779 с | 6,629 / 6,163 с |
| Передача до завершения обеих веток | 12 627 976 Б | 12 306 628 Б |
| Обязательные запросы после готовности | 0 | 0 |
| Canvas / renderer после обоих выходов | 1 / 1 | 1 / 1 |

В обоих режимах при уходе в проекты canvas освобождён. Максимумы calls и треугольников по всем W позам совпали с HF-00, на P наибольшее увеличение в S1 составило 2,78% calls и 0,80% треугольников, ниже порога 10%. Короткая серия сохраняет JS, DOM и ресурсы renderer для оценки повторного прохода. Измерение на физическом мобильном GPU и долговременной тепловой нагрузки остаётся `UNVERIFIED` до релизной матрицы HF-12. [Полная сводка](../../review/HF-03/perf-controlled-summary.tsv) · [Пороги](../../docs/high-fidelity/PERFORMANCE_BUDGETS.md)

Сопоставлены 24 позиции парного CPU/GPU-прогона HF-02 `a1aab4e` → HF-03 `a5d3f66`. Совпадают viewport, framebuffer, DPR, позы, Chromium и GPU. Перед и после каждого профиля проверены AC=1 и `performance`. У всех четырёх трасс нет потери данных и disjoint GPU query. Время холодного пуска измерялось в отдельном процессе Chromium для каждой ориентации. Кандидат готов к управлению за 19,535 с W и 21,147 с P, при пределах 37 и 35 с соответственно. [Снимки AC и профиля A](../../review/HF-03/perf-controlled-reference-profile/power-and-build.txt) · [Снимки B](../../review/HF-03/perf-controlled-candidate-profile/power-and-build.txt) · [Сравнение p95](../../review/HF-03/perf-controlled-profile.tsv) · [Независимый p50/p95 CPU и GPU](../../review/HF-03/reviewer/a5d3-controlled-profile.txt)

На W S0 CPU thread p95 1,410 → 2,023 мс и GPU p95 8,872 → 9,594 мс, на W S1 1,650 → 2,127 мс и 9,723 → 11,007 мс. На P S1 1,381 → 1,805 мс и 8,610 → 11,106 мс. На W S6 GPU p95 32,811 → 15,602 мс в окнах с 21 и 44 валидными пробами. Температура CPU W составила 84 → 92 °C на A, 89 → 88 °C на B. Разница в частоте представленных кадров и температуре ограничивает интерпретацию крупных GPU-дельт одного порядка A→B. Preview был запущен после нетрассируемой матрицы, нагрузка от него при профилировании отдельно не измерялась. Порог кадров подтверждён самостоятельным нетрассируемым прогоном B. В браузерных журналах профиля только исходное предупреждение Three.js о deprecated `Clock`. [W A](../../review/HF-03/perf-controlled-reference-profile/data/desktop-profile.json) · [P A](../../review/HF-03/perf-controlled-reference-profile/data/portrait-profile.json) · [W B](../../review/HF-03/perf-controlled-candidate-profile/data/desktop-profile.json) · [P B](../../review/HF-03/perf-controlled-candidate-profile/data/portrait-profile.json)

| Финальная команда | Результат |
|---|---|
| `npm run check`, `npm run build`, `npm run test:e2e` | Exit 0 на production Build ID `1YQf6x10SBt0x6cjDCpeW`, 11/11 и 14/14 |
| `bash review/HF-03/run-controlled-performance.sh` | Exit 0, исходный `baseline` W/P и парный `profile` A→B. В пороговом журнале 160 PASS. [Runner](../../review/HF-03/perf-controlled-runner.exit) · [Пределы](../../review/HF-03/perf-controlled-limits.log) |
| `python3 review/HF-03/reviewer/performance-audit.py baseline review/HF-03/perf-controlled-candidate-baseline/data a5d3f6644c156db7f5a4af89831bbbe723fdcc3f` | Exit 0 |
| `python3 review/HF-03/reviewer/performance-audit.py profile review/HF-03/perf-controlled-candidate-profile/data a5d3f6644c156db7f5a4af89831bbbe723fdcc3f --reference-dir review/HF-03/perf-controlled-reference-profile/data --reference-sha a1aab4ef416f0da21919a1eddffed0354144fc26` | Exit 0 |

# HF-06 · фазовая приёмка разлома

**PASS по согласованной матрице Intel UHD.** [Независимый фазовый отчёт](../../review/HF-06/revision3/gate/independent-phase.md)

Production `21a694e69fff15f7020ac399d56d7d88d2f18640`, Build ID `RuHZqYA7XDliHCIXOQ0L2`. Воспроизводимый Blender-процесс зафиксирован в `700185d260e50ff08a54c85cb2299c1460b9606e`. Эталон сравнения — принятая production HF-05 `277d9bd0d1463b78c68ef28ccc2acb7da09763e9`, Build ID `I6j7nE9YOrz_x9x8fNMHg`. Исполняемые изменения относительно HF-05 ограничены загрузчиком разлома и его GLB. [Production и fixture](../../review/HF-06/revision3/integrated/gate/manifest.txt) · [Ассет](HF-06-RIFT.md) · [Независимая проверка ассета](../../review/HF-06/rift/revision3/independent.md)

Разлом использует полный LOD 0 на 542 449 треугольников. Просмотрено три нейтральных сравнения и восемь кадров W/P с одинаковой постановкой. Читаются объём нависающих полок, сколы и несколько эшелонов стен. Правый дальний ряд сохраняет слабый геометрический ритм. В финальных кадрах центр пропасти остаётся открытым, правая медуза занимает прежнее положение. [Скол Blender](../../review/HF-06/rift/revision3/studio/comparison-chip.jpg) · [Уступ Blender](../../review/HF-06/rift/revision3/studio/comparison-escarpment.jpg) · [Стены Blender](../../review/HF-06/rift/revision3/studio/comparison-walls.jpg) · [Браузер W](../../review/HF-06/revision3/integrated/W-rift-comparison.jpg) · [Браузер P](../../review/HF-06/revision3/integrated/P-rift-comparison.jpg)

`npm run build` прошёл в production и fixture, `npm run check` — 11/11, `npm run test:e2e` — 14/14. Обе записи проходят рубку 49 м, край разлома 115 м и два возврата на поверхность. На W записано 3 538 событий захвата, на P — 3 781. В обоих манифестах совпадают SHA и Build ID, ошибок браузера нет. [Тесты](../../review/HF-06/revision3/integrated/gate/e2e.log) · [Проход W](../../review/HF-06/revision3/gate/voyage-exact/wide/voyage.mp4) · [Проход P](../../review/HF-06/revision3/gate/voyage-exact/tall/voyage.mp4)

В W Intel UHD измерены 27 окон при 1280×720, DPR 1 и 4× MSAA. Худший p95 составил 33,4 мс, самая низкая средняя частота за окно 38,46 FPS. На S11 число треугольников полного кадра выросло с 570 162 до 1 061 766 и число вызовов с 38 до 62. В S11 зафиксировано 54,37–56,02 FPS и p95 33,3 мс. На обоих подъёмах соблюдены исходные пороги, S8 дал 33,3 мс и S11 16,8 мс, у ватерлинии получено 16,8 и 16,7 мс. [Фаза W](../../review/HF-06/revision3/gate/data/desktop-baseline.json) · [База W](../../review/HF-05/gate/data/desktop-baseline.json)

| Метрика | W 1280×720 | P 390×844 |
| --- | ---: | ---: |
| Худший p95 выдержки | 33,4 мс | 16,8 мс |
| Минимальная средняя частота за окно | 38,46 FPS | 59,34 FPS |
| Холодный доступ к управлению | 10,93 с | 5,79 с |
| Тёплый доступ к управлению | 6,06 с | 5,61 с |
| Трафик обеих веток | 13 838 061 Б | 13 516 713 Б |

В P пройдены исходные пороги всех окон, всплытия и возврата. Оба режима уложились в бюджеты загрузки и сети. Обязательных запросов после готовности нет. При повторном погружении работает один renderer, при уходе из сцены холст освобождается. Матрица Intel UHD выполнена от сети в Performance и прошла полностью. Исходный checker вернул 28 превышений в W, по два показателя на 14 окон. Все они относятся к утверждённому локальному профилю 35 мс и 30 FPS. [Протокол питания](../../review/HF-06/revision3/gate/power.log) · [Матрица Intel UHD](../../review/HF-06/revision3/gate/intel-uhd-acceptance.json) · [Исходный checker](../../review/HF-06/revision3/gate/thresholds.log) · [Фаза P](../../review/HF-06/revision3/gate/data/portrait-baseline.json)

Отдельный парный CPU/GPU профиль снят на обеих версиях от сети в Performance. В обоих прогонах монитор зарегистрировал 0 с GPU-времени других браузеров. В W на S11 медианное GPU-время основного прохода выросло с 11,78 до 15,46 мс, медианное время CPU callback с рендером — с 0,85 до 2,43 мс. В P на S11 медиана GPU выросла с 5,97 до 7,55 мс. На W S10 профильный GPU p95 вырос с 18,52 до 27,91 мс при медианах 16,80 и 17,61 мс. Эти измерения относятся к одному профильному окну на ключ и основному проходу. [Парный CPU/GPU профиль](../../review/HF-06/revision3/gate/matched-profile.json) · [Сырые данные](../../review/HF-06/revision3/gate/data/) · [Профиль HF-05](../../review/HF-06/revision3/gate/reference-profile/)

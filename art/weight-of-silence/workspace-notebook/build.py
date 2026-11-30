"""Рисует разворот тетради с параметрами действующих шейдеров ARTYX."""

import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import random
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[3]
SCENE = ROOT / "src/widgets/ocean-experience/scene"
WAVES = SCENE / "water/waves.ts"
OPTICS = SCENE / "environment/cinematic-water.ts"
MARK = ROOT / "public/textures/weight-of-silence/mark.svg"
FONT_SHA256 = "7af58d70e539c9195cc328617a68c9961ed804a4404b0b818989ba7c013e8776"
NUMBER = r"[-+]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)"
INK = "#263d4c"
FAINT = "#697570"
RULE = "#c8c2ad"
WIDTH = 1600
HEIGHT = 1080


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def source_values():
    vector2 = rf"vec2\(\s*({NUMBER}),\s*({NUMBER})\s*\)"
    scalar = rf",\s*({NUMBER})"
    train = r"train\(p,t," + vector2 + scalar * 4 + r"\s*\)"
    waves = [tuple(map(float, row)) for row in re.findall(train, WAVES.read_text())]
    light = re.search(r"vec3 cinemaLightExtinction\(float deep\) \{([^}]+)}", OPTICS.read_text())
    vector3 = rf"vec3\(\s*({NUMBER}),\s*({NUMBER}),\s*({NUMBER})\s*\)"
    extinction = [tuple(map(float, row)) for row in re.findall(vector3, light[1])] if light else []
    if len(waves) != 4 or len(extinction) != 2:
        raise ValueError("Формат волн или оптики в исходном шейдере изменился")
    return waves, extinction


def paper():
    rng = random.Random(7108)
    canvas = Image.new("RGB", (WIDTH, HEIGHT), "#d8cdb5")
    draw = ImageDraw.Draw(canvas)
    for left in (7, 804):
        draw.rounded_rectangle((left, 6, left + 788, 1073), radius=13, fill="#e8dcc0")
    for y in range(71, 1052, 45):
        draw.line((28, y, 770, y + rng.choice((-1, 0, 1))), fill="#d9d3ba", width=1)
        draw.line((831, y, 1576, y + rng.choice((-1, 0, 1))), fill="#d9d3ba", width=1)
    draw.line((799, 18, 801, 1065), fill="#bab099", width=4)
    for _ in range(3250):
        x = rng.randrange(26, WIDTH - 24)
        y = rng.randrange(20, HEIGHT - 25)
        if not 785 < x < 824:
            draw.point((x, y), fill=rng.choice(("#cfc2a9", "#d9ccb0", "#f0e2c6")))
    return canvas, draw


def axes(draw, put, box, x_labels, y_labels):
    left, top, right, bottom = box
    for step, label in enumerate(y_labels):
        y = bottom - (bottom - top) * step / (len(y_labels) - 1)
        draw.line((left, y, right, y), fill=RULE, width=1)
        put((left - 53, y - 16), label, 28, FAINT)
    for step, label in enumerate(x_labels):
        x = left + (right - left) * step / (len(x_labels) - 1)
        draw.line((x, bottom - 4, x, bottom + 6), fill=INK, width=2)
        put((x - 13, bottom + 12), label, 28, FAINT)
    draw.line((left, top, left, bottom, right, bottom), fill=INK, width=2)


def graph(draw, box, x_range, y_range, value, color):
    left, top, right, bottom = box
    x_min, x_max = x_range
    y_min, y_max = y_range
    points = []
    for step in range(121):
        fraction = step / 120
        x = x_min + fraction * (x_max - x_min)
        y = (value(x) - y_min) / (y_max - y_min)
        points.append((left + fraction * (right - left), bottom - y * (bottom - top)))
    draw.line(points, fill=color, width=3, joint="curve")


def table(put, x, y, titles, data, column):
    for index, title in enumerate(titles):
        put((x + index * column, y), title, 30, FAINT)
    for row_index, row in enumerate(data):
        for column_index, value in enumerate(row):
            put((x + column_index * column, y + 38 + row_index * 38), f"{value:.3g}", 33)


def draw_notebook(font_path, waves, extinction):
    canvas, draw = paper()
    fonts = {size: ImageFont.truetype(str(font_path), size) for size in (28, 30, 33, 38, 42, 63)}

    def put(point, label, size, color=INK):
        draw.text(point, label, font=fonts[size], fill=color)

    put((67, 55), "Волновой профиль", 63)
    put((864, 55), "Свет в воде", 63)
    draw.line((65, 127, 424, 124), fill=INK, width=3)
    draw.line((860, 128, 1128, 125), fill=INK, width=3)
    put((69, 159), "a = k · p − w t + f", 42)
    put((66, 221), "h = сумма A [sin(a) − e cos(2a)]", 42)
    put((71, 280), "grad h = сумма A [cos(a) + 2e sin(2a)] k", 38)
    put((861, 159), "T(s) = exp(−c · s)", 42)
    put((864, 221), "s = max(0, −y) / max(0.3, L.y)", 42)
    put((861, 280), "s — путь до источника, м", 38)

    left_plot = (129, 371, 732, 592)
    axes(draw, put, left_plot, ("−8", "−4", "0", "4", "8"), ("−.75", "0", ".75"))

    def height_at(x):
        height = 0.0
        for kx, _, w, amplitude, steep, phase in waves:
            angle = kx * x - w * 4.7 + phase
            height += amplitude * (math.sin(angle) - steep * math.cos(2 * angle))
        return height

    graph(draw, left_plot, (-8, 8), (-.75, .75), height_at, INK)
    put((154, 666), "сечение z = 0, t = 4.7 с", 38, FAINT)
    table(put, 84, 731, ("k.x", "k.z", "w", "A", "e", "f"), waves, 109)
    put((87, 929), "k в 1/м, w в 1/с", 38, FAINT)
    put((87, 972), "четыре компоненты, h в метрах", 38, FAINT)

    right_plot = (930, 371, 1517, 592)
    axes(draw, put, right_plot, ("0", "15", "30", "45", "60"), ("0", ".5", "1"))
    for coefficient, color in zip(extinction[1], ("#784c46", "#516447", "#425f79"), strict=True):
        graph(draw, right_plot, (0, 60), (0, 1), lambda s: math.exp(-coefficient * s), color)
    put((956, 666), "пропускание в глубоком слое", 38, FAINT)
    table(put, 931, 731, ("сцена", "cR", "cG", "cB"), [(i, *row) for i, row in enumerate(extinction)], 120)
    put((871, 884), "c в 1/м, значения для сцены", 38, FAINT)
    draw.line((894, 990, 1170, 991), fill="#8a938c", width=2)
    draw.line((936, 959, 1045, 1026), fill=INK, width=3)
    draw.line((1045, 1026, 1026, 1023), fill=INK, width=3)
    draw.line((1045, 1026, 1038, 1008), fill=INK, width=3)
    put((968, 926), "L", 38)
    put((1058, 1000), "s", 38)
    mark = subprocess.check_output(["rsvg-convert", "--width=91", "--height=91", str(MARK)])
    with Image.open(io.BytesIO(mark)) as glyph:
        canvas.paste(glyph, (1450, 956), glyph.getchannel("A"))
    return canvas


def draw_scene_notebook(font_path, waves, extinction):
    canvas, draw = paper()
    ink = '#101e29'
    fonts = {size: ImageFont.truetype(str(font_path), size) for size in (59, 75, 91)}

    def put(point, label, size):
        draw.text(point, label, font=fonts[size], fill=ink, stroke_width=4, stroke_fill=ink)

    put((63, 53), 'Волны', 91)
    put((862, 53), 'Свет', 91)
    draw.line((65, 159, 702, 158), fill=ink, width=9)
    draw.line((864, 159, 1520, 157), fill=ink, width=9)
    put((64, 188), 'a = k·p − wt + f', 75)
    put((67, 292), 'h = ∑ A[sin(a)', 75)
    put((163, 384), '− e cos(2a)]', 75)
    put((864, 188), 'T(s) = exp(−c·s)', 75)
    put((863, 292), 's — путь, м', 75)
    put((865, 387), 'c — 1/м', 75)

    def wave(x):
        result = 0
        for kx, _, frequency, amplitude, steepness, phase in waves:
            angle = kx * x - frequency * 4.7 + phase
            result += amplitude * (math.sin(angle) - steepness * math.cos(2 * angle))
        return result

    def draw_plot(box, input_range, output_range, series):
        left, top, right, bottom = box
        x0, x1 = input_range
        y0, y1 = output_range
        draw.line((left, top, left, bottom, right, bottom), fill=ink, width=8)
        for value, color in series:
            points = []
            for step in range(101):
                fraction = step / 100
                sample = value(x0 + (x1 - x0) * fraction)
                height = (sample - y0) / (y1 - y0)
                points.append((left + (right - left) * fraction, bottom - (bottom - top) * height))
            draw.line(points, fill=color, width=12, joint='curve')

    draw_plot((106, 548, 715, 883), (-8, 8), (-.75, .75), [(wave, ink)])
    light = [(lambda distance, c=c: math.exp(-c * distance), color)
             for c, color in zip(extinction[1], ('#351b1b', '#193023', '#15293d'), strict=True)]
    draw_plot((905, 548, 1510, 883), (0, 60), (0, 1), light)
    put((140, 906), 'z = 0, t = 4.7 c', 59)
    put((918, 909), '0…60 м', 59)
    mark = subprocess.check_output(['rsvg-convert', '--width=132', '--height=132', str(MARK)])
    with Image.open(io.BytesIO(mark)) as glyph:
        canvas.paste(glyph, (1427, 911), glyph.getchannel('A'))
    return canvas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--scene", action="store_true")
    args = parser.parse_args()
    if sha256(args.font) != FONT_SHA256:
        raise ValueError("SHA-256 шрифта отличается от канонического исходника Caveat")
    waves, extinction = source_values()
    args.output.mkdir(parents=True, exist_ok=True)
    image = args.output / "engineering-notebook.png"
    draw = draw_scene_notebook if args.scene else draw_notebook
    draw(args.font, waves, extinction).save(image, optimize=True)
    sources = {str(path.relative_to(ROOT)): sha256(path) for path in (WAVES, OPTICS, MARK)}
    manifest = {
        "resolution": [WIDTH, HEIGHT],
        "textureSha256": sha256(image),
        **({"variant": "scene"} if args.scene else {}),
        "sourceFiles": sources,
        "fontSha256": FONT_SHA256,
        "waveTrains": waves,
        "lightExtinctionPerMeter": extinction,
        "waveSection": {"z": 0, "timeSeconds": 4.7},
    }
    (args.output / "notebook-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()

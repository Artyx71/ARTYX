#!/usr/bin/env python3
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser(description="Контактный лист из исходных кадров Playwright")
parser.add_argument("baseline", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--label", default="Baseline")
parser.add_argument("--candidate", type=Path)
parser.add_argument("--candidate-label", default="Cinematic")
parser.add_argument("--current", type=Path)
parser.add_argument("--current-label", default="Current cinematic iteration")
parser.add_argument("--shots", nargs="+", metavar="ID", help="Кадры для прямого сравнения при совпадающей камере")
args = parser.parse_args()

def manifest(directory):
    return json.loads((directory / "manifest.json").read_text())


baseline = manifest(args.baseline)
shots = baseline["shots"]
if args.shots:
    if not args.candidate:
        parser.error("--shots требует --candidate")
    ids = args.shots
elif args.candidate:
    ids = ["whale", "ship-reveal"]
else:
    ids = [shot["id"] for shot in shots]
if args.current and not args.candidate:
    parser.error("--current требует --candidate")
if args.current or args.shots:
    for directory in filter(None, (args.current, args.candidate)):
        compared = manifest(directory)
        for field in ("viewport", "time"):
            if compared[field] != baseline[field]:
                parser.error(f"Разные условия съёмки {field}: {directory}")
        for shot in ids:
            a, b = [next((row for row in entry["shots"] if row["id"] == shot), None) for entry in (baseline, compared)]
            if not a or not b:
                parser.error(f"Нет кадра {shot}: {directory}")
            for field in ("eye", "quaternion", "fov", "pose", "buffer", "dpr"):
                values = [row[instant][field] for row in (a, b) for instant in ("before", "after")]
                same = max(values) - min(values) <= .005 if field == "fov" else all(
                    value == values[0] for value in values
                )
                if not same:
                    parser.error(f"Разная камера {shot}/{field}: {directory}")
width, height, margin, label = (496, 279, 16, 26) if args.current else (
    (608, 342, 16, 26) if args.candidate else (400, 225, 12, 24)
)
cols = 2 if args.candidate and not args.current else 3
rows = len(ids) if args.candidate else (len(ids) + cols - 1) // cols
sheet = Image.new("RGB", (cols * (width + margin) + margin, rows * (height + label + margin) + margin), "#10161b")
draw = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=14)
for index, shot in enumerate(ids):
    sources = [(args.baseline, f"{args.label} · {shot}")]
    if args.current:
        sources.append((args.current, f"{args.current_label} · {shot}"))
    if args.candidate:
        sources.append((args.candidate, f"{args.candidate_label} · {shot}"))
    for side, (folder, caption) in enumerate(sources):
        col = side if args.candidate else index % cols
        row = index if args.candidate else index // cols
        x = margin + col * (width + margin)
        y = margin + row * (height + label + margin)
        draw.text((x, y), caption, font=font, fill="#e8eff3")
        with Image.open(folder / f"{shot}.png") as screenshot:
            frame = screenshot.convert("RGB")
            frame.thumbnail((width, height), Image.Resampling.LANCZOS)
            sheet.paste(frame, (x, y + label))
sheet.save(args.output, quality=94)

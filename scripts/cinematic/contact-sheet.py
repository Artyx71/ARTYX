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
args = parser.parse_args()

shots = json.loads((args.baseline / "manifest.json").read_text())["shots"]
if args.candidate:
    ids = ["whale", "ship-reveal"]
else:
    ids = [shot["id"] for shot in shots]
width, height, margin, label = (608, 342, 16, 26) if args.candidate else (400, 225, 12, 24)
cols = 2 if args.candidate else 3
rows = (len(ids) + cols - 1) // cols
if args.candidate:
    rows = len(ids)
sheet = Image.new("RGB", (cols * (width + margin) + margin, rows * (height + label + margin) + margin), "#10161b")
draw = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=14)
for index, shot in enumerate(ids):
    sources = [(args.baseline, f"{args.label} · {shot}")]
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

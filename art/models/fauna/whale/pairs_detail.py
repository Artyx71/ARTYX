"""Сопоставимые пары без обработки пикселей исходных рендеров."""

from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[4]
output = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "review/HF-04/double-detail/whale"
studio = output / "studio"
font = ImageFont.truetype("/usr/share/fonts/liberation/LiberationSans-Regular.ttf", 22)
for before in sorted(studio.glob("before-*.png")):
    after = studio / before.name.replace("before-", "after-", 1)
    if not after.exists():
        continue
    left, right = Image.open(before).convert("RGB"), Image.open(after).convert("RGB")
    assert left.size == right.size
    sheet = Image.new("RGB", (left.width * 2, left.height + 44), (35, 35, 35))
    sheet.paste(left, (0, 44))
    sheet.paste(right, (left.width, 44))
    draw = ImageDraw.Draw(sheet)
    draw.text((14, 10), "До · LOD 0 · 146 872 треугольника", font=font, fill="white")
    draw.text((left.width + 14, 10), "После · LOD 0 · 273 056 треугольников", font=font, fill="white")
    tag = before.stem.removeprefix("before-")
    sheet.save(output / f"pair-{tag}.jpg", quality=94)

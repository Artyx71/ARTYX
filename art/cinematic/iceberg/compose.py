"""Собирает нейтральные пары без обработки исходных кадров."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path("review/CR-01/asset-pivot/iceberg")
font = ImageFont.load_default(size=17)
for name in ("overview", "underwater"):
    images = [
        Image.open(OUT / "studio" / (version + "-" + name + ".png")).convert("RGB")
        for version in ("before", "after")
    ]
    w, h = images[0].size
    if images[1].size != (w, h):
        raise ValueError("Разные размеры пары " + name)
    canvas = Image.new("RGB", (2 * w + 24, h + 40), "#22272b")
    draw = ImageDraw.Draw(canvas)
    for col, im in enumerate(images):
        x = 8 + col * (w + 8)
        draw.text(
            (x, 8),
            ("Previous asset" if not col else "New sculpt") + " · " + name,
            font=font,
            fill="white",
        )
        canvas.paste(im, (x, 32))
    canvas.save(OUT / "studio" / (name + "-pair.jpg"), quality=94)

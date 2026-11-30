"""Выделяет берег и тыловые хребты Шпицбергена из открытой модели высот."""

import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    region = (30, 660, 1710, 2530)
    width, depth = 113, 45
    surface_height = 36
    with Image.open(args.source) as dem:
        if dem.tag_v2[33550][:2] != (32., 32.) or dem.tag_v2[33922][3:5] != (999904., -599904.):
            raise ValueError("Ожидается исходный тайл ArcticDEM 34_51 v4.1 с шагом 32 м")
        patch = dem.crop(region).resize((width, depth), Image.Resampling.BILINEAR)
        # Сначала идут участки, расположенные ближе к морю в координатах постановки.
        samples = [
            [round(max(0, patch.getpixel((width - 1 - x, depth - 1 - y)) - surface_height)) for x in range(width)]
            for y in range(depth)
        ]

    record = {
        "tile": "34_51_32m_v4.1",
        "doi": "10.7910/DVN/3VDC4W",
        "license": "CC-BY-4.0",
        "sourceSha256": hashlib.sha256(args.source.read_bytes()).hexdigest(),
        "cropPixels": region,
        "resolutionMetres": 32,
        "localWaterReferenceMetres": surface_height,
        "elevationAboveReference": samples,
    }
    args.output.write_text(json.dumps(record, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

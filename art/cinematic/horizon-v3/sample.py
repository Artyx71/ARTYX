"""Прореживает участок ArcticDEM для декоративного дальнего берега ARTYX."""

import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
region = (30, 1250, 1350, 2440)
width, height = 89, 23
with Image.open(args.source) as dem:
    assert dem.tag_v2[33550][:2] == (32., 32.)
    assert dem.tag_v2[33922][3:5] == (999904., -599904.)
    patch = dem.crop(region).resize((width, height), Image.Resampling.BILINEAR)
    # В отчёте остаются исходные метры. Порядок строк задаёт сторону входа в пролив.
    samples = [
        [round(max(0., min(1350., patch.getpixel((width-1-x, height-1-y)) - 34.))) for x in range(width)]
        for y in range(height)
    ]
record = {
    "tile": "34_51_32m_v4.1",
    "doi": "10.7910/DVN/3VDC4W",
    "license": "CC-BY-4.0",
    "sourceSha256": hashlib.sha256(args.source.read_bytes()).hexdigest(),
    "cropPixels": region,
    "resolutionMetres": 32,
    "elevationAboveReference": samples,
}
args.output.write_text(json.dumps(record, separators=(",", ":")) + "\n", encoding="utf-8")

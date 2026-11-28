"""Готовит локальные текстуры окружения из исходных CC0-карт Poly Haven."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
import hashlib
import json
import subprocess

from PIL import Image, ImageChops, ImageEnhance, ImageOps

OUTPUT = Path(__file__).resolve().parents[2] / "public/textures"
LIGHT = "kloofendal_overcast_puresky"
SKY = "mud_road_puresky"


def source(asset, *keys):
    with urlopen(Request(f"https://api.polyhaven.com/files/{asset}", headers={"User-Agent": "ARTYX asset preparation/1.0"})) as response:
        item = json.load(response)
    for key in keys:
        item = item[key]
    with urlopen(Request(item["url"], headers={"User-Agent": "ARTYX asset preparation/1.0"})) as response:
        data = response.read()
    if hashlib.md5(data).hexdigest() != item["md5"]:
        raise ValueError(f"Нарушена контрольная сумма файла {asset}")
    return data


def grade_sky(path):
    with Image.open(path) as panorama:
        top = panorama.crop((0, 0, panorama.width, panorama.height // 2))
        # Правый край просвета заходит на освещённую сторону стены; на горизонте сохраняется тяжёлая облачность.
        band = ImageChops.offset(top.resize((8192, 2048), Image.Resampling.LANCZOS), -426, 0)
        values = ImageOps.autocontrast(ImageOps.grayscale(band), cutoff=(.6, .35))
        graded = ImageOps.colorize(values, black="#233b48", mid="#71848d", white="#e4e9e9", midpoint=126)
        graded.save(OUTPUT / "polar-sky.webp", quality=87, method=6)
        graded.resize((2048, 512), Image.Resampling.LANCZOS).save(OUTPUT / "polar-sky-2k.webp", quality=86, method=6)


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as temporary:
        folder = Path(temporary)
        hdr = folder / "overcast.hdr"
        hdr.write_bytes(source(LIGHT, "hdri", "2k", "hdr"))
        subprocess.run(["magick", hdr, "-resize", "512x256", OUTPUT / "overcast-light.hdr"], check=True)
        sky = folder / "sky.jpg"
        sky.write_bytes(source(SKY, "tonemapped"))
        grade_sky(sky)
        for name, asset, channel in [
            ("firn", "snow_02", "nor_gl"),
            ("cleavage", "marble_cliff_03", "nor_gl"),
            ("shingle", "coast_sand_rocks_02", "Diffuse"),
        ]:
            photo = folder / f"{asset}.jpg"
            photo.write_bytes(source(asset, channel, "1k", "jpg"))
            with Image.open(photo) as texture:
                image = texture.convert("RGB")
                if name == "shingle":
                    image = ImageEnhance.Color(image).enhance(.35)
                image.save(OUTPUT / f"{name}.webp", quality=83, method=6)

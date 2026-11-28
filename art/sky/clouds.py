"""Готовит локальные текстуры окружения из исходных CC0-карт Poly Haven."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
import hashlib
import json
import subprocess

from PIL import Image, ImageChops, ImageEnhance, ImageOps

OUTPUT = Path(__file__).resolve().parents[2] / "public/textures"
SKY = "kloofendal_overcast_puresky"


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


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as temporary:
        folder = Path(temporary)
        hdr = folder / "overcast.hdr"
        hdr.write_bytes(source(SKY, "hdri", "2k", "hdr"))
        subprocess.run(["magick", hdr, "-resize", "512x256", OUTPUT / "overcast-light.hdr"], check=True)
        sky = folder / "sky.jpg"
        sky.write_bytes(source(SKY, "tonemapped"))
        with Image.open(sky) as panorama:
            image = panorama.crop((0, 0, panorama.width, panorama.height // 2)).resize((8192, 2048), Image.Resampling.LANCZOS)
            band = ImageChops.offset(image, -int(image.width * .128), 0)
            graded = ImageOps.colorize(ImageOps.grayscale(band), black="#0d2533", mid="#728594", white="#f5f7f7", midpoint=137)
            graded.save(OUTPUT / "polar-sky.webp", quality=90, method=6)
            graded.resize((2048,512), Image.Resampling.LANCZOS).save(OUTPUT / "polar-sky-2k.webp", quality=88, method=6)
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

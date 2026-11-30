import argparse
from pathlib import Path

from PIL import Image, ImageOps


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    options = parser.parse_args()
    options.output.mkdir(parents=True, exist_ok=True)

    def load(suffix):
        path = options.source / f'rock_surface_{suffix}_2k.jpg'
        with Image.open(path) as image:
            return image.resize((1024, 1024), Image.Resampling.LANCZOS)

    diffuse = ImageOps.colorize(load('Diffuse').convert('L'), '#141b20', '#b2b5b1')
    diffuse.save(options.output / 'WS_Rock_BaseColor.jpg', quality=87, subsampling=0, optimize=True)
    load('nor_gl').convert('RGB').save(
        options.output / 'WS_Rock_Normal.jpg', quality=86, subsampling=0, optimize=True)
    roughness = load('Rough').convert('L').point(lambda value: round(105 + .57 * value))
    white = Image.new('L', roughness.size, 255)
    black = Image.new('L', roughness.size)
    Image.merge('RGB', (white, roughness, black)).save(
        options.output / 'WS_Rock_Roughness.jpg', quality=88, subsampling=0, optimize=True)


if __name__ == '__main__':
    main()

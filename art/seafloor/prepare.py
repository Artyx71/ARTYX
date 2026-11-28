"""Загружает CC0-скан берега Poly Haven и сохраняет оптимизированный GLB для дна."""
import hashlib
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

ASSET = "coast_land_rocks_02"
ROOT = Path(__file__).resolve().parents[2]


def verify_download(entry, path):
    path.parent.mkdir(exist_ok=True, parents=True)
    with urlopen(Request(entry["url"], headers={"User-Agent": "ARTYX asset preparation/1.0"}), timeout=90) as stream:
        data = stream.read()
    if hashlib.md5(data).hexdigest() != entry["md5"]:
        raise ValueError(f"Неверная контрольная сумма для {path.name}")
    path.write_bytes(data)


def optimise(source):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.name = "Glacial shelf"
            mod = obj.modifiers.new("Детализация для браузера", "DECIMATE")
            mod.ratio = min(1, 9000 / max(1, len(obj.data.polygons)))
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)
            for face in obj.data.polygons:
                face.use_smooth = True
    bpy.ops.export_scene.gltf(filepath=str(ROOT / "public/models/coastal-shelf.glb"), export_format="GLB", export_texcoords=True, export_image_format="JPEG", export_jpeg_quality=83)


if __name__ == "__main__":
    if "--" in sys.argv:
        optimise(Path(sys.argv[-1]))
    else:
        with urlopen(Request("https://api.polyhaven.com/files/" + ASSET, headers={"User-Agent": "ARTYX asset preparation/1.0"}), timeout=45) as meta:
            gltf = json.load(meta)["gltf"]["1k"]["gltf"]
        with TemporaryDirectory() as tmp:
            path = Path(tmp)
            files = [*gltf["include"].items(), ("rock.gltf", gltf)]
            with ThreadPoolExecutor(max_workers=4) as workers:
                list(workers.map(lambda f: verify_download(f[1], path / f[0]), files))
            from PIL import Image
            for photo in path.rglob("*.jpg"):
                with Image.open(photo) as image:
                    pixels = image.convert("RGB")
                pixels.save(photo, quality=85, optimize=True)
            subprocess.run([sys.argv[1] if len(sys.argv)>1 else "blender", "-b", "--python-exit-code", "1", "-P", __file__, "--", path / "rock.gltf"], check=True)

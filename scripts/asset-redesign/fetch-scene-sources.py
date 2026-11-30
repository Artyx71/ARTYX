"""Получает авторские glTF-наборы для Blender и сверяет контрольные суммы."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser()
parser.add_argument("directory", type=Path)
args = parser.parse_args()


def read(url):
    request = Request(url, headers={"User-Agent": "ARTYX-asset-redesign/1.0"})
    with urlopen(request, timeout=45) as response:
        return response.read()


def save(path, url, digest, method):
    data = read(url)
    if hashlib.new(method, data).hexdigest() != digest:
        raise ValueError(f"Контрольная сумма не совпала у {url}")
    file = args.directory / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(data)
    return {"file": str(path), "url": url, "sha256": hashlib.sha256(data).hexdigest()}


def polyhaven(name):
    metadata = json.loads(read(f"https://api.polyhaven.com/files/{name}"))
    asset = metadata["gltf"]["1k"]["gltf"]
    return [
        save(Path(name) / path, entry["url"], entry["md5"], "md5")
        for path, entry in [(f"{name}_1k.gltf", asset), *asset["include"].items()]
    ]


def tevy():
    return [save(
        "tevy-trawler-v1.glb", "https://tevy.dev/models/fishing-trawler/v1/lod0.glb",
        "2faa0962fc7fb6d9c9b8f4b8dd9cb691f3a9531c08475b090a406a0b87ded457", "sha256",
    )]


def corrosion():
    name = "rusty_metal_sheet"
    metadata = json.loads(read(f"https://api.polyhaven.com/files/{name}"))
    entries = []
    for slot in ("Diffuse", "Rough"):
        entry = metadata[slot]["1k"]["jpg"]
        entries.append(save(f"{name}-{slot}.jpg", entry["url"], entry["md5"], "md5"))
    return entries


names = ["rock_face_01", "rock_face_02", "utility_box_02", "vintage_radio_transceiver", "life_jacket",
         "industrial_wall_lamp"]
with ThreadPoolExecutor(max_workers=len(names) + 2) as pool:
    pending = [pool.submit(polyhaven, name) for name in names] + [pool.submit(tevy), pool.submit(corrosion)]
    sources = [entry for task in pending for entry in task.result()]
(args.directory / "scene-source-hashes.json").write_text(json.dumps(sources, indent=2) + "\n", encoding="utf8")

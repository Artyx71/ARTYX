"""Загружает два исходных прибрежных скана и сохраняет их контрольные суммы."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
args = parser.parse_args()


def read(url):
    request = Request(url, headers={"User-Agent": "ARTYX-asset-redesign/1.0"})
    with urlopen(request, timeout=90) as response:
        return response.read()


hashes = []
for name in ("coastal_cliff_01", "coastal_cliff_02"):
    metadata = json.loads(read(f"https://api.polyhaven.com/files/{name}"))
    model = metadata["gltf"]["1k"]["gltf"]
    for file, entry in [(f"{name}_1k.gltf", model), *model["include"].items()]:
        path = Path(name) / file
        destination = args.output / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        payload = destination.read_bytes() if destination.exists() else read(entry["url"])
        if hashlib.md5(payload).hexdigest() != entry["md5"]:
            raise ValueError(f"Контрольная сумма не совпала у {path}")
        destination.write_bytes(payload)
        hashes.append({"path": path.as_posix(), "url": entry["url"], "sha256": hashlib.sha256(payload).hexdigest()})
(args.output / "cliff-sha256.json").write_text(json.dumps(hashes, indent=2) + "\n", encoding="utf-8")

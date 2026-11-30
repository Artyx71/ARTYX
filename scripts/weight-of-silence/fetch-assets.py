"""Получает выбранные исходники WS и сохраняет проверяемое происхождение файлов."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
from urllib.parse import urlparse
from urllib.request import Request, urlopen
import zipfile


MODEL_NAMES = (
    "wooden_table_02",
    "painted_wooden_chair_01",
    "desk_lamp_arm_01",
    "boulder_01",
)
BUNDLE_URL = "https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip"
BUNDLE_HASH = "811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515"
ALLOWED_HOSTS = {"api.polyhaven.com", "dl.polyhaven.org", "download.blender.org"}


def read(url):
    if urlparse(url).hostname not in ALLOWED_HOSTS:
        raise ValueError(f"Недопустимый источник {url}")
    request = Request(url, headers={"User-Agent": "ARTYX-The-Weight-of-Silence/1.0"})
    with urlopen(request, timeout=60) as response:
        return response.read()


def safe_path(value):
    path = PurePosixPath(value)
    if path.is_absolute() or ".." in path.parts or "\\" in value:
        raise ValueError(f"Недопустимый путь {value}")
    return Path(*path.parts)


def save(directory, relative, url, expected, method="md5"):
    path = directory / safe_path(str(relative))
    data = path.read_bytes() if path.is_file() else read(url)
    if hashlib.new(method, data).hexdigest() != expected:
        raise ValueError(f"Контрольная сумма не совпала у {url}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return {
        "file": str(relative),
        "sourceUrl": url,
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
    }


def polyhaven(directory, name, texture=False):
    info_url = f"https://api.polyhaven.com/info/{name}"
    files_url = f"https://api.polyhaven.com/files/{name}"
    info = json.loads(read(info_url))
    files = json.loads(read(files_url))
    folder = directory / name
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "info.json").write_text(json.dumps(info, indent=2) + "\n")
    (folder / "files.json").write_text(json.dumps(files, indent=2) + "\n")
    if texture:
        entries = [
            (f"{name}_{slot}_2k.jpg", files[slot]["2k"]["jpg"])
            for slot in ("Diffuse", "nor_gl", "Rough")
        ]
    else:
        asset = files["gltf"]["1k"]["gltf"]
        entries = [(f"{name}_1k.gltf", asset), *asset.get("include", {}).items()]
    downloaded = [
        save(directory, Path(name) / safe_path(relative), entry["url"], entry["md5"])
        for relative, entry in entries
    ]
    return {
        "id": name, "name": info["name"], "authors": info["authors"],
        "page": f"https://polyhaven.com/a/{name}",
        "license": "CC0-1.0", "licenseUrl": "https://polyhaven.com/license",
        "metadataUrls": [info_url, files_url], "files": downloaded,
    }


def bundle(directory):
    entry = save(directory, "human-base-meshes-bundle-v1.4.1.zip", BUNDLE_URL, BUNDLE_HASH, "sha256")
    archive_path = directory / entry["file"]
    extracted = directory / "human-base-meshes-v1.4.1"
    with zipfile.ZipFile(archive_path) as archive:
        for item in archive.infolist():
            relative = safe_path(item.filename)
            if stat.S_ISLNK(item.external_attr >> 16):
                raise ValueError(f"Ссылка в архиве {item.filename}")
            if item.is_dir():
                continue
            data = archive.read(item)
            target = extracted / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
    return {
        "id": "blender-human-base-meshes-v1.4.1",
        "name": "Human Base Meshes v1.4.1",
        "authors": ["Blender Studio and community contributors"],
        "page": "https://www.blender.org/download/demo-files/#assets",
        "license": "CC0-1.0",
        "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
        "files": [entry],
        "extracted": str(extracted.relative_to(directory)),
    }


def main():
    parser = argparse.ArgumentParser(description="Получение проверенных открытых исходников WS-02")
    parser.add_argument("directory", type=Path)
    parser.add_argument("--models", nargs="+", choices=MODEL_NAMES, default=list(MODEL_NAMES))
    parser.add_argument("--human-bundle", action="store_true")
    parser.add_argument("--stone-texture", action="store_true")
    args = parser.parse_args()
    args.directory.mkdir(parents=True, exist_ok=True)
    sources = [polyhaven(args.directory, name) for name in args.models]
    if args.human_bundle:
        sources.append(bundle(args.directory))
    if args.stone_texture:
        sources.append(polyhaven(args.directory, "rock_surface", texture=True))
    manifest = {
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "sources": sources,
    }
    (args.directory / "source-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"Проверено наборов исходников: {len(sources)}")


if __name__ == "__main__":
    main()

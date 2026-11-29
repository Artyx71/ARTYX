"""Собирает два GLB судна с общими побайтно одинаковыми картами."""

import argparse
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import re
import struct


STEMS = ("wreck-exterior", "wreck-interior")
SUFFIXES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def read_glb(path):
    binary = path.read_bytes()
    magic, version, length, json_length, tag = struct.unpack_from("<4sIII4s", binary)
    assert (magic, version, length, tag) == (b"glTF", 2, len(binary), b"JSON")
    bin_length, tag = struct.unpack_from("<I4s", binary, 20 + json_length)
    assert tag == b"BIN\0" and len(binary) == bin_length + 28 + json_length
    doc = json.loads(binary[20:20 + json_length])
    assert len(doc["buffers"]) == 1
    return doc, memoryview(binary)[28 + json_length:]


def view_data(doc, binary, index):
    view = doc["bufferViews"][index]
    start = view.get("byteOffset", 0)
    return binary[start:start + view["byteLength"]]


def images(doc, binary, path):
    return [
        bytes(view_data(doc, binary, image["bufferView"])) if "bufferView" in image
        else (path.parent / image["uri"]).read_bytes()
        for image in doc["images"]
    ]


def remap_views(value, callback):
    if isinstance(value, dict):
        if "bufferView" in value:
            value["bufferView"] = callback(value["bufferView"])
        for key, child in value.items():
            if key != "bufferView":
                remap_views(child, callback)
    elif isinstance(value, list):
        for child in value:
            remap_views(child, callback)


def semantic(path):
    doc, binary = read_glb(path)
    content = images(doc, binary, path)
    views = doc["bufferViews"]
    result = {k: deepcopy(v) for k, v in doc.items() if k not in ("buffers", "bufferViews")}
    for item, data in zip(result["images"], content, strict=True):
        item.pop("bufferView", None)
        item.pop("uri", None)
        item["sha256"] = sha256(data).hexdigest()

    def describe(index):
        view = {k: v for k, v in views[index].items() if k not in ("buffer", "byteOffset")}
        return {**view, "sha256": sha256(view_data(doc, binary, index)).hexdigest()}

    remap_views(result, describe)
    return result


def write_glb(source, target, shared):
    doc, binary = read_glb(source)
    removed = set()
    for image, content in zip(doc["images"], images(doc, binary, source), strict=True):
        name = shared.get(sha256(content).hexdigest())
        if name is not None:
            removed.add(image.pop("bufferView"))
            image["uri"] = f"../textures/wreck/{name}"

    offsets = {}
    kept = []
    payload = bytearray()
    for i, view in enumerate(doc["bufferViews"]):
        if i in removed:
            continue
        offsets[i] = len(kept)
        kept.append({**view, "byteOffset": len(payload)})
        payload.extend(view_data(doc, binary, i))
        payload.extend(b"\0" * (-len(payload) % 4))
    doc["bufferViews"] = kept
    doc["buffers"][0]["byteLength"] = len(payload)
    remap_views(doc, offsets.__getitem__)
    encoded = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    encoded += b" " * (-len(encoded) % 4)
    target.write_bytes(
        struct.pack("<4sIII4s", b"glTF", 2, len(encoded) + len(payload) + 28, len(encoded), b"JSON")
        + encoded + struct.pack("<I4s", len(payload), b"BIN\0") + payload
    )
    assert semantic(source) == semantic(target), f"Изменились данные {source.name}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="Каталог с двумя встроенными GLB")
    parser.add_argument("--output", type=Path, required=True, help="Выходной каталог public")
    options = parser.parse_args()
    paths = [options.source / f"{name}.glb" for name in STEMS]
    targets = [options.output / "models" / path.name for path in paths]
    assert all(source.resolve() != target.resolve() for source, target in zip(paths, targets, strict=True))
    assets = []
    for path in paths:
        doc, binary = read_glb(path)
        assert all("bufferView" in image for image in doc["images"])
        assets.append({
            sha256(payload).hexdigest(): (image, payload)
            for image, payload in zip(doc["images"], images(doc, binary, path), strict=True)
        })
    common = assets[0].keys() & assets[1].keys()
    assert common, "У судна нет одинаковых встроенных карт"
    textures = options.output / "textures" / "wreck"
    textures.mkdir(parents=True, exist_ok=True)
    targets[0].parent.mkdir(parents=True, exist_ok=True)
    shared = {}
    for digest in sorted(common):
        source, payload = assets[0][digest]
        assert payload == assets[1][digest][1]
        stem = re.sub(r"[^a-z0-9_-]", "-", source["name"].lower())
        shared[digest] = f"{stem}-{digest[:12]}.{SUFFIXES[source['mimeType']]}"
        (textures / shared[digest]).write_bytes(payload)
    for source, target in zip(paths, targets, strict=True):
        write_glb(source, target, shared)
    before = sum(path.stat().st_size for path in paths)
    after = sum(path.stat().st_size for path in targets) + sum(
        (textures / name).stat().st_size for name in shared.values()
    )
    print(json.dumps({"textures": shared, "before": before, "after": after, "saved": before - after},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

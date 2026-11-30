#!/usr/bin/env python3
import hashlib
import io
import json
import struct
from pathlib import Path

from PIL import Image


def triangle_count(mode, count):
    if mode == 4:
        return count // 3
    if mode in (5, 6):
        return max(count - 2, 0)
    return 0


def inspect_glb(path):
    data = path.read_bytes()
    magic, version, size, json_end, chunk_type = struct.unpack_from("<4sIII4s", data)
    if (magic, version, size, chunk_type) != (b"glTF", 2, len(data), b"JSON"):
        raise ValueError(f"Некорректный заголовок GLB: {path}")
    document = json.loads(data[20:20 + json_end])
    binary = memoryview(data)[28 + json_end:]
    accessors = document["accessors"]
    meshes = []
    for mesh in document["meshes"]:
        triangles, vertices, missing = 0, 0, 0
        for primitive in mesh["primitives"]:
            attributes = primitive["attributes"]
            count = accessors[attributes["POSITION"]]["count"]
            indices = accessors[primitive["indices"]]["count"] if "indices" in primitive else count
            triangles += triangle_count(primitive.get("mode", 4), indices)
            vertices += count
            missing += "NORMAL" not in attributes
        meshes.append({"name": mesh.get("name"), "triangles": triangles, "vertices": vertices,
                       "primitives": len(mesh["primitives"]), "primitivesWithoutNormals": missing})

    nodes = document["nodes"]
    linked = []
    def visit(index):
        node = nodes[index]
        if "mesh" in node:
            linked.append(node["mesh"])
        for child in node.get("children", []):
            visit(child)
    for scene_root in document["scenes"][document.get("scene", 0)]["nodes"]:
        visit(scene_root)

    images = []
    for item in document.get("images", []):
        if "bufferView" in item:
            view = document["bufferViews"][item["bufferView"]]
            offset = view.get("byteOffset", 0)
            source = io.BytesIO(binary[offset:offset + view["byteLength"]])
        else:
            source = path.parent / item["uri"]
        with Image.open(source) as image:
            images.append({"name": item.get("name"), "format": image.format, "size": image.size})
    materials = []
    for item in document.get("materials", []):
        pbr = item.get("pbrMetallicRoughness", {})
        materials.append({"name": item.get("name"), "baseMap": "baseColorTexture" in pbr,
                          "ormMap": "metallicRoughnessTexture" in pbr, "normalMap": "normalTexture" in item,
                          "aoMap": "occlusionTexture" in item, "metallic": pbr.get("metallicFactor", 1),
                          "roughness": pbr.get("roughnessFactor", 1), "alphaMode": item.get("alphaMode", "OPAQUE"),
                          "vertexColorPrimitives": sum("COLOR_0" in primitive["attributes"]
                                                       for mesh in document["meshes"] for primitive in mesh["primitives"]
                                                       if primitive.get("material") == len(materials))})
    return {"path": str(path), "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data),
            "uniqueTriangles": sum(part["triangles"] for part in meshes),
            "sceneTriangles": sum(meshes[index]["triangles"] for index in linked),
            "sceneVertices": sum(meshes[index]["vertices"] for index in linked),
            "meshNodes": len(linked), "meshes": meshes, "images": images, "materials": materials,
            "extensions": document.get("extensionsUsed", [])}


print(json.dumps([inspect_glb(path) for path in sorted(Path("public/models").rglob("*.glb"))],
                 ensure_ascii=False, indent=2))

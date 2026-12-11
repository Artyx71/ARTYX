#!/usr/bin/env bash
# Запуск из корня проекта, Blender 4.5.17 LTS и glTF Transform 4.5.
set -euo pipefail
out=review/DC/guardian
mkdir -p "$out"
model=public/models/weight-of-silence/guardian.glb
git show "7b073f6:$model" > "$out/source.glb"
echo "1095054b33426ece20ed141aef771c10ad46b2720f594bda2f25f3be630a38c1  $out/source.glb" | sha256sum --check
gltf() { npm exec --package=@gltf-transform/cli@4.5.0 -- gltf-transform "$@"; }
gltf copy "$out/source.glb" "$out/base.glb"
blender -b -t 4 --python-exit-code 1 -P scripts/directors-cut/guardian.py -- base >"$out/sculpt.log" 2>&1
gltf meshopt "$out/stone.glb" "$out/packed.glb" --level high --quantize-position 16 --quantize-normal 12
gltf validate "$out/packed.glb" > "$out/validation.log" 2>&1
gltf copy "$out/packed.glb" "$out/reimport.glb"
cp "$out/packed.glb" "$model"

#!/usr/bin/env bash
# Скала, ледниковые лужи и проверка опор по экспортированной мебели.
set -euo pipefail
out=review/DC/island
mkdir -p "$out"
gltf() { npm exec --package=@gltf-transform/cli@4.5.0 -- gltf-transform "$@"; }
gltf_modules="$(npm exec --package=@gltf-transform/cli@4.5.0 -- sh -c 'dirname "$(dirname "$(command -v gltf-transform)")"')"
model=public/models/weight-of-silence
node scripts/directors-cut/island-contacts.mjs "$gltf_modules" "$model/workspace.glb" "$out/contacts.json"
blender -b -t 4 --python-exit-code 1 -P scripts/directors-cut/island.py >"$out/sculpt.log" 2>&1
gltf meshopt "$out/shelf.glb" "$out/packed.glb" --level high --quantize-position 16 --quantize-normal 12
gltf validate "$out/packed.glb" > "$out/validation.log" 2>&1
node art/weight-of-silence/workspace/check-island.mjs "$gltf_modules" "$out/packed.glb" "$out/contacts.json" "$out/report.json"
cp "$out/packed.glb" "$model/island.glb"

#!/usr/bin/env bash
set -euo pipefail
output_dir="${1:-review/WS-05/workspace/build}"
asset_name="${2:-workspace}"
gltf_modules="$(npm exec --offline --package=@gltf-transform/cli@4.5.0 -- sh -c 'dirname "$(dirname "$(command -v gltf-transform)")"')"
node art/weight-of-silence/workspace/prepare-export.mjs "$gltf_modules" "$output_dir" "$asset_name"
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform webp "$output_dir/${asset_name}-tangent.glb" "$output_dir/${asset_name}-webp.glb" --lossless false --quality 95 --effort 70 --pattern '*1k*'
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform meshopt "$output_dir/${asset_name}-webp.glb" "$output_dir/${asset_name}.glb" --level high --quantize-position 16 --quantize-normal 12 --quantize-texcoord 16
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform validate "$output_dir/${asset_name}.glb" > "$output_dir/${asset_name}-validation.log" 2>&1

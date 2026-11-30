#!/usr/bin/env bash
set -euo pipefail

output_dir="${1:-review/WS-03/guardian/build}"
gltf_modules="$(npm exec --offline --package=@gltf-transform/cli@4.5.0 -- sh -c 'dirname "$(dirname "$(command -v gltf-transform)")"')"
node art/weight-of-silence/guardian/prepare-export.mjs "$gltf_modules" "$output_dir"
for level in 0 1 2; do
  npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform webp \
    "$output_dir/guardian-lod$level-tangent.glb" "$output_dir/guardian-lod$level-webp.glb" --lossless true --effort 70
  npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform meshopt \
    "$output_dir/guardian-lod$level-webp.glb" "$output_dir/guardian-lod$level.glb" \
    --level high --quantize-position 16 --quantize-normal 12 --quantize-texcoord 16
  npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform validate \
    "$output_dir/guardian-lod$level.glb" > "$output_dir/guardian-lod$level-validation.log" 2>&1
done

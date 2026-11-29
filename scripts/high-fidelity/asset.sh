#!/usr/bin/env bash
set -euo pipefail
if [[ $# -lt 1 || $# -gt 2 || ! -f $1 || $1 != *.glb ]]; then
  echo 'Использование: bash scripts/high-fidelity/asset.sh <asset.glb> [лимит-байтов]' >&2
  exit 2
fi
asset=$(realpath -- "$1")
bytes=$(wc -c < "$asset")
echo "Размер GLB: $bytes байт"
if [[ $# -eq 2 ]]; then
  if [[ ! $2 =~ ^[1-9][0-9]*$ ]] || (( bytes > $2 )); then
    echo "Некорректный или превышенный лимит: $2" >&2
    exit 1
  fi
fi
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform inspect "$asset"
npm exec --offline --package=@gltf-transform/cli@4.5.0 -- gltf-transform validate "$asset"

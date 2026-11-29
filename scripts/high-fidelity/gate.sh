#!/usr/bin/env bash
set -euo pipefail
cd -- "$(git rev-parse --show-toplevel)"
python3 scripts/high-fidelity/state.py validate
npm run check
npm run build
npm run test:e2e

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
kit_python="${KIT_PYTHON:-python3.11}"

# The bulk builder validates the generated media guide's analytics markup.
# Seed the directory on a fresh checkout, then rebuild it from the full inventory.
if [[ ! -f public/collections/media/index.html ]]; then
  "$kit_python" portal/build.py --directories-only
fi
node ops/build-bulk.cjs
"$kit_python" portal/build.py
"$kit_python" ops/check-public-links.py

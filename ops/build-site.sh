#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
kit_python="${KIT_PYTHON:-python3.11}"
if [[ -n "${KIT_SITEMAP_BASELINE:-}" ]] &&
    [[ ! -r "$KIT_SITEMAP_BASELINE" || ! -f "$KIT_SITEMAP_BASELINE" ||
       "$KIT_SITEMAP_BASELINE" -ef public/sitemap.xml ]]; then
  printf '%s\n' 'KIT_SITEMAP_BASELINE must name a readable snapshot outside the build output.' >&2
  exit 2
fi

# The bulk builder validates the generated media guide's analytics markup.
# Seed the directory on a fresh checkout, then rebuild it from the full inventory.
if [[ ! -f public/collections/media/index.html ]]; then
  "$kit_python" portal/build.py --directories-only
fi
node ops/build-bulk.cjs
"$kit_python" portal/build.py
"$kit_python" ops/check-public-links.py
if [[ -n "${KIT_SITEMAP_BASELINE:-}" ]]; then
  "$kit_python" ops/check-sitemap-release.py "$KIT_SITEMAP_BASELINE" public/sitemap.xml
fi

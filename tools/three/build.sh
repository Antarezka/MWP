#!/bin/sh
# Rebuild android/app/src/main/assets/game/src/vendor/three/three.water.js: three.js 0.187.0 tree-shaken to tools/three/entry.js.
# The full library is not shipped: it is ~2 MB and carries audio / blob code the game's WebView checks forbid.
set -e
root=$(cd "$(dirname "$0")/../.." && pwd); tmp=$(mktemp -d)
cp "$root/tools/three/entry.js" "$tmp/entry.js"; cd "$tmp"; npm init -y >/dev/null; npm i -s three@0.187.0 esbuild@0.25.12 >/dev/null
npx esbuild entry.js --bundle --format=esm --minify --legal-comments=inline \
  --banner:js="/*! three.js r187 (subset) - Copyright 2010-2026 Three.js Authors - MIT, see LICENSE. Built by tools/three/build.sh */" \
  --outfile="$root/android/app/src/main/assets/game/src/vendor/three/three.water.js"

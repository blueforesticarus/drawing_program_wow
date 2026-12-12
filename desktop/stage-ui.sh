#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p ui
rm -f ui/{mark,wordmark}.svg
cp ../dist/{index.html,style.css,app.js,library.js,animation.js,fonts.js,google-fonts.json,canvas-tools.js,gif-codec.js,icons.js,icons.png,palettes.js,palette-worker.js,color-picker.js,mark.png,wordmark.png,night-garden.webp,third-party-notices.txt} ui/
cp -R ../dist/fonts ui/

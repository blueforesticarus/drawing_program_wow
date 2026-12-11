#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
output="$(realpath -m "${1:-/tmp/pixel-desk-build}")"
mkdir -p "$output/windows-resources" ui
cp ../dist/{index.html,style.css,app.js,library.js,animation.js,fonts.js,google-fonts.json,canvas-tools.js,gif-codec.js,mark.svg,wordmark.svg,third-party-notices.txt} ui/
cp -R ../dist/fonts ui/
rsvg-convert -w 256 -h 256 ../dist/mark.svg > "$output/windows-resources/dp-wow.png"
cp windows-resources.json "$output/windows-resources/resources.json"
go run github.com/tc-hib/go-winres@v0.3.3 make --arch amd64 --in "$output/windows-resources/resources.json" --out rsrc
export CGO_ENABLED=0
for target in linux/amd64 windows/amd64 darwin/arm64 darwin/amd64; do
  system="${target%/*}"
  arch="${target#*/}"
  flags="-s -w"
  if [ "$system" = windows ]; then flags="$flags -H=windowsgui"; fi
  GOOS="$system" GOARCH="$arch" go build -buildvcs=false -trimpath -ldflags "$flags" -o "$output/pixel-desk-$system-$arch" .
done
: > "$output/THIRD-PARTY-NOTICES.txt"
go list -m -f '{{if .Dir}}{{.Path}} {{.Dir}}{{end}}' all | while read -r module directory; do
  case "$module" in
    ""|pixeldesk.local/*) continue ;;
  esac
  printf '\n%s\n\n' "$module" >> "$output/THIRD-PARTY-NOTICES.txt"
  find "$directory" -maxdepth 1 -iname 'license*' -type f -exec cat {} + >> "$output/THIRD-PARTY-NOTICES.txt"
done
printf '\nGo standard library\n\n' >> "$output/THIRD-PARTY-NOTICES.txt"
cat "$(go env GOROOT)/LICENSE" ../dist/third-party-notices.txt >> "$output/THIRD-PARTY-NOTICES.txt"
python3 package.py "$output" ../dist

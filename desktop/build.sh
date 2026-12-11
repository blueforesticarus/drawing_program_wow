#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
output="$(realpath -m "${1:-/tmp/pixel-desk-build}")"
mkdir -p "$output" ui
cp ../dist/{index.html,style.css,app.js,library.js,mark.svg} ui/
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
cat "$(go env GOROOT)/LICENSE" >> "$output/THIRD-PARTY-NOTICES.txt"
python3 package.py "$output" ../dist

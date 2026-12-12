#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
output="$(realpath -m "${1:-/tmp/pixel-desk-build}")"
mkdir -p "$output/windows-resources"
bash stage-ui.sh
python3 -B -c 'from pathlib import Path; from sys import argv; from package import make_ico; make_ico(Path(argv[1]), Path(argv[2]))' \
  ../dist/mark.png "$output/windows-resources/dp-wow.ico"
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

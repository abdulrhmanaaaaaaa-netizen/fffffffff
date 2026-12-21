#!/bin/sh
set -eu

ROOT=$(CDPATH= cd "$(dirname "$0")" && pwd)
OUTPUT=${1:-"$ROOT/dist"}

case "$OUTPUT" in
  "$ROOT"|"$ROOT/"|"$ROOT/."|"."|"./"|"/")
    echo "Refusing to use the project root as the build output directory." >&2
    exit 2
    ;;
esac

rm -rf -- "$OUTPUT"
mkdir -p -- "$OUTPUT/assets"
cp "$ROOT/index.html" "$ROOT/styles.css" "$ROOT/app.js" "$ROOT/favicon.svg" "$OUTPUT/"
cp -R "$ROOT/assets/." "$OUTPUT/assets/"
cp "$ROOT/_headers" "$ROOT/_routes.json" "$OUTPUT/"

echo "Cloudflare Pages static output ready: $OUTPUT"

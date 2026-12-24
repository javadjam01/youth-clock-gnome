#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

UUID="youth-clock@javadjam01.github.io"
SCHEMA_FILE="schemas/org.gnome.shell.extensions.youth-clock.gschema.xml"
OUT_DIR="$ROOT_DIR/dist"

glib-compile-schemas --strict schemas/
mkdir -p "$OUT_DIR"

gnome-extensions pack \
    --force \
    --out-dir="$OUT_DIR" \
    --extra-source=battery.js \
    --extra-source=countdown.js \
    --schema="$SCHEMA_FILE" \
    .

gnome-extensions install --force --print-uuid "$OUT_DIR/${UUID}.shell-extension.zip"
echo "Installed ${UUID}. If GNOME Shell has not loaded it yet on Wayland, log out and back in, then run:"
echo "  gnome-extensions enable ${UUID}"

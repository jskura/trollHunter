#!/bin/bash
# Generate PNG icons from SVG
# Requires: ImageMagick (convert) or Inkscape

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ICONS_DIR="$SCRIPT_DIR/../extension/public/icons"
SVG_FILE="$ICONS_DIR/icon.svg"

echo "Generating icons from $SVG_FILE..."

# Check for tools
if command -v convert &> /dev/null; then
    echo "Using ImageMagick..."
    for size in 16 32 48 128; do
        convert -background none -resize ${size}x${size} "$SVG_FILE" "$ICONS_DIR/icon${size}.png"
        echo "  Created icon${size}.png"
    done
elif command -v inkscape &> /dev/null; then
    echo "Using Inkscape..."
    for size in 16 32 48 128; do
        inkscape --export-type=png --export-filename="$ICONS_DIR/icon${size}.png" -w $size -h $size "$SVG_FILE"
        echo "  Created icon${size}.png"
    done
else
    echo "Error: Neither ImageMagick nor Inkscape found."
    echo "Please install one of them:"
    echo "  Ubuntu/Debian: sudo apt install imagemagick"
    echo "  macOS: brew install imagemagick"
    echo "  Windows: Download from https://imagemagick.org/script/download.php"
    exit 1
fi

echo "Done! Icons generated in $ICONS_DIR"

#!/bin/bash
set -e

VERSION="${1:-dev}"
RELEASES_DIR="releases"

echo "Building linfra v${VERSION}..."

# Create releases directory
mkdir -p "$RELEASES_DIR"

# Platforms to build for
PLATFORMS=(
  "x86_64-unknown-linux-gnu"
  "x86_64-apple-darwin"
  "aarch64-apple-darwin"
  "x86_64-pc-windows-msvc"
)

NAMES=(
  "linfra-linux-x64"
  "linfra-macos-x64"
  "linfra-macos-arm64"
  "linfra-windows-x64.exe"
)

# Build for each platform
for i in "${!PLATFORMS[@]}"; do
  PLATFORM="${PLATFORMS[$i]}"
  NAME="${NAMES[$i]}"
  OUTPUT="$RELEASES_DIR/$NAME"

  echo "Building for $PLATFORM..."
  deno compile \
    --allow-all \
    --target "$PLATFORM" \
    --output "$OUTPUT" \
    linfra.ts

  echo "✓ Built: $OUTPUT"
done

echo ""
echo "✅ All builds complete!"
echo ""
echo "Release files in $RELEASES_DIR/:"
ls -lh "$RELEASES_DIR/"

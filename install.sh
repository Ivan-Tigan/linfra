#!/bin/sh
set -e

# Detect OS and architecture
OS="$(uname -s)"
ARCH="$(uname -m)"

case "$OS" in
  Linux*)
    case "$ARCH" in
      x86_64) BINARY="linfra-linux-x64" ;;
      *) echo "Unsupported architecture: $ARCH"; exit 1 ;;
    esac
    ;;
  Darwin*)
    case "$ARCH" in
      x86_64) BINARY="linfra-macos-x64" ;;
      arm64) BINARY="linfra-macos-arm64" ;;
      *) echo "Unsupported architecture: $ARCH"; exit 1 ;;
    esac
    ;;
  *)
    echo "Unsupported OS: $OS"
    echo "Please download manually from https://github.com/Ivan-Tigan/linfra/releases"
    exit 1
    ;;
esac

echo "Installing linfra for $OS $ARCH..."

# Download binary
TEMP_FILE="/tmp/linfra-$$.tmp"
DOWNLOAD_URL="https://github.com/Ivan-Tigan/linfra/releases/latest/download/$BINARY"

echo "Downloading from $DOWNLOAD_URL..."
curl -fsSL "$DOWNLOAD_URL" -o "$TEMP_FILE"

# Make executable
chmod +x "$TEMP_FILE"

# Install to /usr/local/bin (requires sudo)
INSTALL_DIR="/usr/local/bin"
if [ -w "$INSTALL_DIR" ]; then
  mv "$TEMP_FILE" "$INSTALL_DIR/linfra"
else
  echo "Installing to $INSTALL_DIR (requires sudo)..."
  sudo mv "$TEMP_FILE" "$INSTALL_DIR/linfra"
fi

echo ""
echo "✅ linfra installed successfully!"
echo ""
echo "Run 'linfra' to get started."

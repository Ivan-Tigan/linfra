#!/bin/bash
# Wrapper script for linfra CLI

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

exec deno run --allow-all "$SCRIPT_DIR/linfra.ts" "$@"

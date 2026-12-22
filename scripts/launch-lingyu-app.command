#!/bin/bash
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/Library/pnpm/bin:$HOME/.local/share/pnpm:$HOME/.volta/bin:$PATH"
cd "$REPO_ROOT" || exit 1
pnpm app

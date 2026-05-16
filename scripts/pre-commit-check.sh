#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR/Client"
if [ ! -d "node_modules" ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
fi
npm run lint -- --max-warnings=0
npm run build
cd "$ROOT_DIR/Server"
if [ ! -d "node_modules" ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
fi

npm run type-check
npm run build

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# ---------------- Done ----------------
echo -e "${GREEN}✨ All pre-commit checks passed!${NC}"


# ---------------- Done ----------------
echo -e "${GREEN}✨ All pre-commit checks passed!${NC}"


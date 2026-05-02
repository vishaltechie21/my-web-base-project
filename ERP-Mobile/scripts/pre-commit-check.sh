#!/bin/bash

# Standalone script to run pre-commit lint check manually
# Runs ONLY lint in the root folder

set -e  # Exit immediately on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Get the root directory of the project (parent of this script)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo ":mag: Running pre-commit lint check (root only)..."
echo ""

# Ensure package.json exists in root
if [ ! -f "${ROOT_DIR}/package.json" ]; then
  echo -e "${RED}:x: Error: package.json not found in root directory${NC}"
  exit 1
fi

cd "$ROOT_DIR"

# Run lint
# ❌ FAILS on BOTH errors AND warnings
echo -e "${YELLOW}:broom: Running lint (errors + warnings blocked)...${NC}"

if ! npm run lint -- --max-warnings=0; then
  echo -e "${RED}:x: Linting failed!${NC}"
  echo -e "${RED}Please fix all lint errors/warnings before committing.${NC}"
  exit 1
fi

echo -e "${GREEN}:white_check_mark: Lint check passed (no warnings)!${NC}"
echo ""
echo -e "${GREEN}:sparkles: Pre-commit lint check passed!${NC}"

exit 0

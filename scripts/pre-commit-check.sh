#!/bin/bash

# Standalone script to run pre-commit checks manually
# Enforces lint (with baseline) + build checks

set -e

# ---------------- Colors ----------------
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# ---------------- Baselines ----------------
MAX_WARNINGS=60
MAX_ERRORS=250

# ---------------- Paths ----------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CUSTOM_BACKEND_DIR="${ROOT_DIR}/custom-backend"

echo "🔍 Running pre-commit checks..."
echo ""

# ---------------- Structure checks ----------------
if [ ! -d "$CUSTOM_BACKEND_DIR" ]; then
  echo -e "${RED}❌ Error: custom-backend directory not found at ${CUSTOM_BACKEND_DIR}${NC}"
  exit 1
fi

if [ ! -f "${ROOT_DIR}/package.json" ]; then
  echo -e "${RED}❌ Error: package.json not found in root directory${NC}"
  exit 1
fi

if [ ! -f "${CUSTOM_BACKEND_DIR}/package.json" ]; then
  echo -e "${RED}❌ Error: package.json not found in custom-backend directory${NC}"
  exit 1
fi

# ---------------- Step 1: ESLint (count-based) ----------------
echo -e "${YELLOW}📋 Step 1: Running ESLint (warnings ≤ ${MAX_WARNINGS}, errors ≤ ${MAX_ERRORS})...${NC}"
cd "$ROOT_DIR"

LINT_JSON=$(mktemp)

# Run ESLint directly for clean JSON output
npx eslint . -f json > "$LINT_JSON" 2>/dev/null || true

WARNINGS=$(jq '[.[].warningCount] | add' "$LINT_JSON")
ERRORS=$(jq '[.[].errorCount] | add' "$LINT_JSON")

rm "$LINT_JSON"

echo "🔢 ESLint results:"
echo "   Warnings: $WARNINGS / $MAX_WARNINGS"
echo "   Errors:   $ERRORS / $MAX_ERRORS"
echo ""

if [ "$WARNINGS" -gt "$MAX_WARNINGS" ]; then
  echo -e "${RED}❌ Lint warnings exceeded baseline!${NC}"
  exit 1
fi

if [ "$ERRORS" -gt "$MAX_ERRORS" ]; then
  echo -e "${RED}❌ Lint errors exceeded baseline!${NC}"
  exit 1
fi

echo -e "${GREEN}✅ ESLint check passed (within baseline)!${NC}"
echo ""

# ---------------- Step 2: Root build ----------------
echo -e "${YELLOW}🔨 Step 2: Running build in root directory...${NC}"

if ! npm run build; then
  echo -e "${RED}❌ Build failed in root directory!${NC}"
  exit 1
fi

echo -e "${GREEN}✅ Root build check passed!${NC}"
echo ""

# ---------------- Step 3: Custom-backend build ----------------
echo -e "${YELLOW}🔨 Step 3: Running build in custom-backend directory...${NC}"
cd "$CUSTOM_BACKEND_DIR"

if ! npm run build; then
  echo -e "${RED}❌ Build failed in custom-backend directory!${NC}"
  exit 1
fi

echo -e "${GREEN}✅ Custom-backend build check passed!${NC}"
echo ""

# ---------------- Done ----------------
echo -e "${GREEN}✨ All pre-commit checks passed!${NC}"
exit 0


#!/bin/bash

# Standalone script to run pre-commit checks manually
# Enforces STRICT lint (no warnings, no errors) + build checks

set -e

# ---------------- Colors ----------------
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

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

# ---------------- Step 1: ESLint (STRICT) ----------------
echo -e "${YELLOW}📋 Step 1: Running ESLint (zero tolerance for warnings & errors)...${NC}"
cd "$ROOT_DIR"

LINT_JSON=$(mktemp)

# Run ESLint with JSON output (do not fail immediately)
npx eslint . -f json > "$LINT_JSON" 2>/dev/null || true

WARNINGS=$(jq '[.[].warningCount] | add' "$LINT_JSON")
ERRORS=$(jq '[.[].errorCount] | add' "$LINT_JSON")

rm "$LINT_JSON"

echo "🔢 ESLint results:"
echo "   Warnings: $WARNINGS (strictly enforced)"
echo "   Errors:   $ERRORS (strictly enforced)"
echo ""

# ❌ Any warning or error fails the check
if [ "$WARNINGS" -ne 0 ] || [ "$ERRORS" -ne 0 ]; then
  echo -e "${RED}❌ Lint check failed! Fix all warnings and errors before committing.${NC}"
  exit 1
fi

echo -e "${GREEN}✅ ESLint check passed (clean)!${NC}"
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


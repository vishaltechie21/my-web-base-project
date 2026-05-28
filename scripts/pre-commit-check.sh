#!/bin/bash
set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo -e "${YELLOW}📋 Running pre-commit checks...${NC}"

# ---------------- Step 1: Client Checks ----------------
echo -e "${YELLOW}⏳ Setting up Client...${NC}"
cd "$ROOT_DIR/Client"
if [ ! -d "node_modules" ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
fi

echo -e "${YELLOW}📋 Running Client Lint...${NC}"
if ! npm run lint -- --max-warnings=0; then
  echo -e "${RED}❌ Client Lint check failed! Fix all warnings and errors before committing.${NC}"
  exit 1
fi
echo -e "${GREEN}✅ Client Lint passed!${NC}"

echo -e "${YELLOW}🔨 Running Client Build...${NC}"
if ! npm run build; then
  echo -e "${RED}❌ Client Build failed!${NC}"
  exit 1
fi
echo -e "${GREEN}✅ Client Build passed!${NC}"

# ---------------- Step 2: Server Checks ----------------
echo -e "${YELLOW}⏳ Setting up Server...${NC}"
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

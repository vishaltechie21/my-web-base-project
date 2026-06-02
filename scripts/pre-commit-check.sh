#!/bin/bash
set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# ---------------- Step 1: Client Lint ----------------
echo -e "${YELLOW}📋 Step 1: Running Client ESLint (zero tolerance)...${NC}"
cd "$ROOT_DIR/Client"
if [ ! -d "node_modules" ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
fi
npm run lint -- --max-warnings=0
echo -e "${GREEN}✅ Client lint passed!${NC}"
echo ""

# ---------------- Step 2: Client Build ----------------
echo -e "${YELLOW}🔨 Step 2: Running Client build...${NC}"
npm run build
echo -e "${GREEN}✅ Client build passed!${NC}"
echo ""

# ---------------- Step 3: Server Type Check ----------------
echo -e "${YELLOW}🔍 Step 3: Running Server type-check...${NC}"
cd "$ROOT_DIR/Server"
if [ ! -d "node_modules" ]; then
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
fi
npm run type-check
echo -e "${GREEN}✅ Server type-check passed!${NC}"
echo ""

# ---------------- Step 4: Server Build ----------------
echo -e "${YELLOW}🔨 Step 4: Running Server build...${NC}"
npm run build
echo -e "${GREEN}✅ Server build passed!${NC}"
echo ""

# ---------------- Done ----------------
echo -e "${GREEN}✨ All pre-commit checks passed!${NC}"

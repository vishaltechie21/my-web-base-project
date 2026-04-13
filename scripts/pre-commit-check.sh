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


if [ ! -f "${CUSTOM_BACKEND_DIR}/package.json" ]; then
  echo -e "${RED}❌ Error: package.json not found in custom-backend directory${NC}"
  exit 1
fi

# ---------------- Step 1: ESLint (STRICT) ----------------
echo -e "${YELLOW}📋 Step 1: Running ESLint (zero tolerance for warnings & errors)...${NC}"
cd "$ROOT_DIR"

# Run ESLint directly and fail if there are warnings or errors
if ! npx eslint . --max-warnings=0; then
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


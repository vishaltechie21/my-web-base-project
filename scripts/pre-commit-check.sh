#!/bin/bash

# Standalone script to run pre-commit checks manually
# This can be used for testing or running checks outside of git hooks

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Get the root directory of the project
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CUSTOM_BACKEND_DIR="${ROOT_DIR}/custom-backend"

echo "🔍 Running pre-commit checks..."
echo ""

# Check if custom-backend directory exists
if [ ! -d "$CUSTOM_BACKEND_DIR" ]; then
  echo -e "${RED}❌ Error: custom-backend directory not found at ${CUSTOM_BACKEND_DIR}${NC}"
  exit 1
fi

# Check if package.json exists in root
if [ ! -f "${ROOT_DIR}/package.json" ]; then
  echo -e "${RED}❌ Error: package.json not found in root directory${NC}"
  exit 1
fi
 
# Check if package.json exists in custom-backend
if [ ! -f "${CUSTOM_BACKEND_DIR}/package.json" ]; then
  echo -e "${RED}❌ Error: package.json not found in custom-backend directory${NC}"
  exit 1
fi

# Step 1: Run build in root directory
echo -e "${YELLOW}🔨 Step 1: Running build in root directory...${NC}"
cd "$ROOT_DIR"

if ! npm run build; then
  echo -e "${RED}❌ Build failed in root directory!${NC}"
  echo ""
  echo -e "${RED}Please fix all build errors before committing.${NC}"
  exit 1
fi

echo -e "${GREEN}✅ Root build check passed!${NC}"
echo ""

# Step 2: Run build in custom-backend folder
echo -e "${YELLOW}🔨 Step 2: Running build in custom-backend folder...${NC}"
cd "$CUSTOM_BACKEND_DIR"

if ! npm run build; then
  echo -e "${RED}❌ Build failed in custom-backend folder!${NC}"
  echo ""
  echo -e "${RED}Please fix all build errors before committing.${NC}"
  exit 1
fi

echo -e "${GREEN}✅ Custom-backend build check passed!${NC}"
echo ""

echo -e "${GREEN}✨ All pre-commit checks passed!${NC}"
exit 0


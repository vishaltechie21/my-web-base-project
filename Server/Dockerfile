# -------- Build stage --------
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY Client/package.json ./Client/
COPY Server/package.json ./Server/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build --workspace=Server

# Prune dev dependencies to keep the image small
RUN npm prune --omit=dev

# -------- Runtime stage --------
FROM node:20-alpine AS runner
WORKDIR /app

# Install Chromium and dependencies for Puppeteer
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont

# Tell Puppeteer to use the installed Chromium
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
ENV NODE_ENV=production

# Copy required files from builder
COPY --from=builder /app/package.json ./
COPY --from=builder /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/Server/package.json ./Server/
COPY --from=builder /app/Server/dist ./dist

EXPOSE 3001

CMD ["node", "dist/server.js"]

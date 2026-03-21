# -------- Build stage --------
FROM node:20-alpine AS builder
WORKDIR /app

# Install Chromium and dependencies for Puppeteer
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    nodejs \
    npm

# Tell Puppeteer to skip installing Chrome v. download and use the installed one
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Build-time environment (so Vite can access VITE_* during build)
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_APP_URL
ARG VITE_API_BASE_URL
ARG VITE_GOOGLE_ADS_CLIENT_ID
ARG VITE_GOOGLE_ADS_CLIENT_SECRET
ARG VITE_GOOGLE_ADS_DEVELOPER_TOKEN
ARG VITE_META_ADS_CLIENT_ID
ARG VITE_META_ADS_CLIENT_SECRET
ARG VITE_LINKEDIN_ADS_CLIENT_ID
ARG VITE_LINKEDIN_ADS_CLIENT_SECRET
ARG VITE_X_ADS_CLIENT_ID
ARG VITE_X_ADS_CLIENT_SECRET
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID

ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY}
ENV VITE_APP_URL=${VITE_APP_URL}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_GOOGLE_ADS_CLIENT_ID=${VITE_GOOGLE_ADS_CLIENT_ID}
ENV VITE_GOOGLE_ADS_CLIENT_SECRET=${VITE_GOOGLE_ADS_CLIENT_SECRET}
ENV VITE_GOOGLE_ADS_DEVELOPER_TOKEN=${VITE_GOOGLE_ADS_DEVELOPER_TOKEN}
ENV VITE_META_ADS_CLIENT_ID=${VITE_META_ADS_CLIENT_ID}
ENV VITE_META_ADS_CLIENT_SECRET=${VITE_META_ADS_CLIENT_SECRET}
ENV VITE_LINKEDIN_ADS_CLIENT_ID=${VITE_LINKEDIN_ADS_CLIENT_ID}
ENV VITE_LINKEDIN_ADS_CLIENT_SECRET=${VITE_LINKEDIN_ADS_CLIENT_SECRET}
ENV VITE_X_ADS_CLIENT_ID=${VITE_X_ADS_CLIENT_ID}
ENV VITE_X_ADS_CLIENT_SECRET=${VITE_X_ADS_CLIENT_SECRET}
ENV VITE_FIREBASE_API_KEY=${VITE_FIREBASE_API_KEY}
ENV VITE_FIREBASE_AUTH_DOMAIN=${VITE_FIREBASE_AUTH_DOMAIN}
ENV VITE_FIREBASE_PROJECT_ID=${VITE_FIREBASE_PROJECT_ID}
ENV VITE_FIREBASE_STORAGE_BUCKET=${VITE_FIREBASE_STORAGE_BUCKET}
ENV VITE_FIREBASE_MESSAGING_SENDER_ID=${VITE_FIREBASE_MESSAGING_SENDER_ID}
ENV VITE_FIREBASE_APP_ID=${VITE_FIREBASE_APP_ID}

# Install dependencies first (better layer caching)
COPY package.json package-lock.json* ./
# Install including devDependencies (tsc, vite) for build
RUN npm ci --no-audit --no-fund --include=dev || npm ci --no-audit --no-fund

# Install backend dependencies
COPY custom-backend/package.json custom-backend/package-lock.json* ./custom-backend/
RUN cd custom-backend && npm ci --no-audit --no-fund

# Copy source
COPY . .

# Build
RUN npm run build
# Build backend
RUN cd custom-backend && npm run build

# -------- Runtime stage --------
FROM nginx:1.27-alpine AS runner

WORKDIR /usr/share/nginx/html

# Remove default content
RUN rm -rf ./*

# Copy built assets
COPY --from=builder /app/dist ./

# Nginx config for SPA
COPY ./nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]



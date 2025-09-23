# -------- Build stage --------
FROM node:20-alpine AS builder
WORKDIR /app

# Build-time environment (so Vite can access VITE_* during build)
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_APP_URL
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY}
ENV VITE_APP_URL=${VITE_APP_URL}

# Install dependencies first (better layer caching)
COPY package.json package-lock.json* ./
# Install including devDependencies (tsc, vite) for build
RUN npm ci --no-audit --no-fund --include=dev || npm ci --no-audit --no-fund

# Copy source
COPY . .

# Build
RUN npm run build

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



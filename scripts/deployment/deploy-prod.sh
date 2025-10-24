#!/bin/bash

# Production Environment Deployment Script
# This script helps you deploy to production environment

set -e

echo "🚀 Deploying RushClick CRM to Production Environment..."

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    echo "❌ Error: .env.production file not found!"
    echo "Please create .env.production with your production Supabase credentials."
    exit 1
fi

# Copy production environment file
echo "📋 Setting up production environment..."
cp .env.production .env

# Install dependencies
echo "📦 Installing dependencies..."
npm ci

# Link to production project
echo "🔗 Linking to production project..."
npm run db:link:prod

# Generate TypeScript types for production
echo "🔧 Generating TypeScript types for production..."
npm run gen:types:prod

# Build for production
echo "🏗️ Building for production..."
npm run build:prod

# Deploy database migrations to production
echo "🗄️ Deploying database migrations to production..."
npm run db:push:prod

# Build custom backend for production
echo "🔧 Building custom backend for production..."
cd custom-backend && npm run build && cd ..

# Build Docker image for production
echo "🐳 Building Docker image for production..."
docker build -t rushclick-crm:production .

echo "✅ Production deployment completed successfully!"
echo ""
echo "📝 Next steps:"
echo "1. Update your .env.production with actual Supabase project details"
echo "2. Run 'docker-compose up -d' to start production services"
echo "3. Your application will be available on port 5173"

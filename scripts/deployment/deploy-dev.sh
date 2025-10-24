#!/bin/bash

# Development Environment Deployment Script
# This script helps you deploy to development environment

set -e

echo "🚀 Deploying RushClick CRM to Development Environment..."

# Check if .env.development exists
if [ ! -f ".env.development" ]; then
    echo "❌ Error: .env.development file not found!"
    echo "Please create .env.development with your development Supabase credentials."
    exit 1
fi

# Copy development environment file
echo "📋 Setting up development environment..."
cp .env.development .env

# Install dependencies
echo "📦 Installing dependencies..."
npm ci

# Link to development project
echo "🔗 Linking to development project..."
npm run db:link:dev

# Generate TypeScript types for development
echo "🔧 Generating TypeScript types for development..."
npm run gen:types:dev

# Build for development
echo "🏗️ Building for development..."
npm run build:dev

# Deploy database migrations to development
echo "🗄️ Deploying database migrations to development..."
npm run db:push:dev

# Build custom backend for development
echo "🔧 Building custom backend for development..."
cd custom-backend && npm run build && cd ..

# Check if Docker is available
if ! command -v docker &> /dev/null; then
    echo "❌ Error: Docker is not installed or not in PATH!"
    echo "Please install Docker first: https://docs.docker.com/get-docker/"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ Error: Docker Compose is not installed or not in PATH!"
    echo "Please install Docker Compose first: https://docs.docker.com/compose/install/"
    exit 1
fi

# Start Docker services for development
echo "🐳 Starting Docker services for development..."
echo "📦 Building and starting containers..."
docker-compose up -d --build

# Wait a moment for services to start
sleep 5

# Check if services are running
echo "🔍 Checking Docker services status..."
docker-compose ps

echo "✅ Development deployment completed successfully!"
echo ""
echo "📝 Services are now running:"
echo "1. Frontend (React CRM): http://localhost:5173"
echo "2. Backend (API Server): http://localhost:3001"
echo "3. Docker containers are running in the background"
echo ""
echo "📋 Useful commands:"
echo "- View logs: docker-compose logs -f"
echo "- Stop services: docker-compose down"
echo "- Restart services: docker-compose restart"
echo "- Check status: docker-compose ps"

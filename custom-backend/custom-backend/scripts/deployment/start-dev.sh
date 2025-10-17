#!/bin/bash

# Custom Backend Development Environment Script
# This script helps you run the custom backend in development mode

set -e

echo "🚀 Starting RushClick CRM Custom Backend in Development Mode..."

# Check if .env.development exists
if [ ! -f ".env.development" ]; then
    echo "❌ Error: .env.development file not found!"
    echo "Please create .env.development with your development Supabase credentials."
    exit 1
fi

# Copy development environment file
echo "📋 Setting up development environment..."
cp .env.development .env

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm ci
fi

# Build TypeScript
echo "🏗️ Building TypeScript..."
npm run build

# Start development server
echo "⚡ Starting development server..."
npm run dev

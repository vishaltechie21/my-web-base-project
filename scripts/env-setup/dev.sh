#!/bin/bash

# Development Environment Setup Script
# Copies .env.development to .env

set -e

echo "🚀 Setting up Development Environment..."

# Check if .env.development exists
if [ ! -f ".env.development" ]; then
    echo "❌ Error: .env.development file not found!"
    echo "Please create .env.development with your development Supabase credentials."
    exit 1
fi

# Copy development environment file
echo "📋 Copying .env.development to .env..."
cp .env.development .env

echo "✅ Development environment setup completed!"
echo "📝 .env.development has been copied to .env"

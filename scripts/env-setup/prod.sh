#!/bin/bash

# Production Environment Setup Script
# Copies .env.production to .env

set -e

echo "🚀 Setting up Production Environment..."

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    echo "❌ Error: .env.production file not found!"
    echo "Please create .env.production with your production Supabase credentials."
    exit 1
fi

# Copy production environment file
echo "📋 Copying .env.production to .env..."
cp .env.production .env

echo "✅ Production environment setup completed!"
echo "📝 .env.production has been copied to .env"

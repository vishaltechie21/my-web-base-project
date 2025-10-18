# Environment Setup Guide

This guide explains how to set up separate databases and environments for development and production in RushClick CRM.

## Overview

RushClick CRM supports multiple environments to ensure proper separation between development and production data. This setup includes:

- **Development Environment**: For local development and testing
- **Production Environment**: For live application deployment

## Prerequisites

- Supabase account
- Node.js and npm installed
- Docker (for production deployment)

## Environment Configuration

### 1. Environment Files

The project includes several environment configuration files:

- `.env.development` - Development environment configuration
- `.env.production` - Production environment configuration
- `.env` - Active environment file (created from above files)

### 2. Required Environment Variables

All environment files should contain the following variables:

```bash
# Supabase Configuration
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Google Ads API Configuration
VITE_GOOGLE_ADS_CLIENT_ID=your_google_ads_client_id
VITE_GOOGLE_ADS_CLIENT_SECRET=your_google_ads_client_secret
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_google_ads_developer_token

# Meta Ads API Configuration
VITE_META_ADS_CLIENT_ID=your_meta_ads_client_id
VITE_META_ADS_CLIENT_SECRET=your_meta_ads_client_secret

# LinkedIn Ads API Configuration
VITE_LINKEDIN_ADS_CLIENT_ID=your_linkedin_ads_client_id
VITE_LINKEDIN_ADS_CLIENT_SECRET=your_linkedin_ads_client_secret

# X (Twitter) Ads API Configuration
VITE_X_ADS_CLIENT_ID=your_x_ads_client_id
VITE_X_ADS_CLIENT_SECRET=your_x_ads_client_secret

# Firebase Configuration
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_firebase_auth_domain
VITE_FIREBASE_PROJECT_ID=your_firebase_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_firebase_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_firebase_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
```

## Supabase Project Setup

### 1. Create Development Project

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Click "New Project"
3. Choose your organization
4. Enter project name: `rushclick-crm-dev`
5. Enter database password
6. Select region closest to your development location
7. Click "Create new project"

### 2. Create Production Project

1. Repeat the same process for production:
2. Project name: `rushclick-crm-prod`
3. Select region closest to your users
4. Use a strong, unique password

### 3. Get Project Credentials

For each project, you'll need:

1. **Project URL**: Found in Settings > API
2. **Anon Key**: Found in Settings > API (public key)
3. **Service Role Key**: Found in Settings > API (secret key)

## Development Setup

### 1. Configure Development Environment

```bash
# Copy the development template
cp .env.development .env

# Edit the .env file with your development Supabase credentials
nano .env
```

### 2. Set Up Development Database

```bash
# Link to your development project
npx supabase link --project-ref your-dev-project-id

# Push your schema to development
npm run db:push:dev

# Generate TypeScript types
npm run gen:types:dev
```

### 3. Start Development Server

```bash
# Install dependencies
npm ci

# Start development server
npm run dev
```

## Production Setup

### 1. Configure Production Environment

```bash
# Copy the production template
cp .env.production .env

# Edit the .env file with your production Supabase credentials
nano .env
```

### 2. Deploy to Production

#### Option A: Using Deployment Scripts

```bash
# Deploy to production using the automated script
./scripts/deployment/deploy-prod.sh
```

#### Option B: Manual Deployment

```bash
# Set up production environment
cp .env.production .env

# Install dependencies
npm ci

# Generate TypeScript types for production
npm run gen:types:prod

# Build for production
npm run build:prod

# Deploy database migrations
npm run db:push:prod

# Build Docker image
docker build -t rushclick-crm:production .
```

### 3. Run Production Services

```bash
# Start production services with Docker Compose
docker-compose up -d
```

## Environment-Specific Commands

The project includes environment-specific npm scripts:

### Development Commands
- `npm run dev` - Start development server
- `npm run build:dev` - Build for development
- `npm run db:push:dev` - Push migrations to dev database
- `npm run fn:deploy:dev` - Deploy functions to dev project
- `npm run gen:types:dev` - Generate types for dev project

### Production Commands
- `npm run build:prod` - Build for production
- `npm run db:push:prod` - Push migrations to prod database
- `npm run fn:deploy:prod` - Deploy functions to prod project
- `npm run gen:types:prod` - Generate types for prod project
- `npm run preview:prod` - Preview production build

## Database Management

### Migrations

Database migrations are managed through Supabase CLI:

```bash
# Create a new migration
npx supabase migration new migration_name

# Apply migrations to development
npm run db:push:dev

# Apply migrations to production
npm run db:push:prod
```

### Seeding Data

Development data can be seeded using:

```bash
# Seed development database
npx supabase db seed --project-id your-dev-project-id
```

## Security Considerations

### Environment Variables

- Never commit `.env` files to version control
- Use different API keys for development and production
- Rotate production keys regularly
- Use strong passwords for production databases

### Database Access

- Development: Use anon key for client-side operations
- Production: Use service role key only for server-side operations
- Enable Row Level Security (RLS) on all tables
- Regularly audit database permissions

## Troubleshooting

### Common Issues

1. **Environment variables not loading**
   - Ensure `.env` file exists and has correct format
   - Check that variable names start with `VITE_`
   - Restart development server after changes

2. **Database connection errors**
   - Verify Supabase project URL and keys
   - Check if project is paused (free tier limitation)
   - Ensure database password is correct

3. **Build failures**
   - Check that all required environment variables are set
   - Verify API keys are valid and not expired
   - Ensure TypeScript types are generated

### Getting Help

- Check Supabase documentation: https://supabase.com/docs
- Review project logs in Supabase dashboard
- Check browser console for client-side errors
- Review server logs for backend issues

## Best Practices

1. **Environment Separation**
   - Always use separate Supabase projects for dev/prod
   - Never use production data in development
   - Test all changes in development first

2. **Version Control**
   - Never commit environment files
   - Use `.env.example` as template
   - Document all required environment variables

3. **Deployment**
   - Use automated deployment scripts
   - Test production builds locally first
   - Monitor application after deployment

4. **Database Management**
   - Use migrations for schema changes
   - Backup production database regularly
   - Test migrations on development first

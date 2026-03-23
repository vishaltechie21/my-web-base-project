# 🚀 MaxPine CRM - Lead Management System

A comprehensive Customer Relationship Management (CRM) system for lead management with hierarchical user roles and dynamic permissions, built with React.js, TypeScript, Vite, and Supabase.

## 📋 Table of Contents

- [📚 Developer Quick Start](#-developer-quick-start)
- [System Overview](#system-overview)
- [User Hierarchy & Roles](#user-hierarchy--roles)
- [Lead Assignment Flow](#lead-assignment-flow)
- [Technical Stack](#technical-stack)
- [Database Schema](#database-schema)
- [API Architecture](#api-architecture)
- [Features](#features)
- [Project Structure](#project-structure)
- [Setup & Installation](#setup--installation)
- [Environment Configuration](#environment-configuration)
- [Development Workflow](#development-workflow)
- [Deployment](#deployment)

---

## 📚 Developer Quick Start

### For New Engineers

**Getting started?** Follow this path:

1. **First, understand the project**: [DEVELOPMENT.md](./documentation/DEVELOPMENT.md) - 5 min read
   - How routes are organized
   - How to add a new API endpoint
   - How services work
   - Code patterns and examples

2. **Understand the database**: [SCHEMA.md](./documentation/SCHEMA.md) - 10 min read
   - Main tables (users, leads, projects)
   - Relationships between tables
   - Sample queries

3. **Reference the API structure**: [API_STRUCTURE.md](./documentation/API_STRUCTURE.md)
   - All endpoints organized by domain
   - Request/response examples
   - Error standards

4. **Clone template for new features**:
   ```bash
   # Follow the "Adding a New API Endpoint" section in DEVELOPMENT.md
   # Copy an existing service/controller and adapt it
   ```

### Key Scripts

```bash
# Development
npm run dev              # Start backend server
npm run build            # TypeScript compilation check
npm run build:frontend   # Build frontend with Vite

# Database
supabase start          # Local Supabase stack
supabase stop           # Stop local stack

# Testing
curl -X POST http://localhost:3000/api/crm/users \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com"}'
```

### Architecture at a Glance

```
Request → Route (/api/{domain}/{resource})
  ↓
Controller (validates, orchestrates)
  ↓
Service (BaseService - business logic, logging, retry)
  ↓
Database / External API
  ↓
Response (SuccessResponse / ErrorResponse - standardized)
```

Every endpoint follows this same clean pattern. See [DEVELOPMENT.md](./documentation/DEVELOPMENT.md) for step-by-step examples.

---

## 🎯 System Overview

Maxpine CRM is designed to manage leads through a multi-level hierarchical system where:
- **Administrator** (You - CRM Owner) has full system control
- **Organization** (Company Owners) manage their organizations
- **Manager** (Department/Team Managers) handle specific teams
- **Agent** (Sales Representatives) work with assigned leads

## 👥 User Hierarchy & Roles

```
Administrator (CRM Owner)
├── Organization (Company Owner)
│   ├── Manager (Team Manager)
│   │   └── Agent (Sales Rep)
│   │   └── Agent (Sales Rep)
│   └── Manager (Team Manager)
│       └── Agent (Sales Rep)
└── Orrganization (Company Owner)
│   ├── Manager (Team Manager)
│   │   └── Agent (Sales Rep)
│   │   └── Agent (Sales Rep)
│   └── Manager (Team Manager)
│       └── Agent (Sales Rep)
```

### Role Definitions

#### 🔑 Administrator (CRM Owner)
- **Full system access** and control
- Create and manage Organizations
- Set dynamic permissions for all roles
- View all leads across the entire system
- System configuration and maintenance

#### 🏢 Organization (Company Owner)
- **Company-level management**
- Get lead From the multiple sources Like Google Ads, Meta and etc.
- Create and manage Managers (with Administrator approval)
- Assign leads to Managers
- Company-wide analytics and reporting
- User management within their organization

#### 👨‍💼 Manager (Team Manager)
- **Team-level management**
- View leads assigned by Organization
- Create and manage Agents (with Administrator approval)
- Assign leads to Agents
- Team performance tracking
- Lead qualification and prioritization

#### 👤 Agent (Sales Representative)
- **Lead execution**
- View assigned leads
- Update lead status and information
- Communication tracking
- Personal performance metrics
- Lead conversion activities

## 🔄 Lead Assignment Flow

```
2. Organization Get lead from the multiple Add Sources Like, google Ads, Meta, CalBombar and etc
   ↓
3. Organization assigns leads to Manager
   ↓
4. Manager assigns leads to Agent
   ↓
5. Agent works on assigned leads
```

### Lead States
- **New** → **Qualified** → **Contacted** → **Negotiation** → **Won/Lost**
- Each state can have custom sub-states based on business requirements

## 🛠 Technical Stack

### Frontend
- **React.js 18+** - UI Framework
- **TypeScript** - Type Safety
- **Vite** - Build Tool & Development Server
- **ShadCn & Tailwind CSS** - Styling Framework
- **React Router** - Client-side Routing
- **TenStack Query** - Client State Management

### Backend & Database
- **Supabase** - Backend-as-a-Service
  - PostgreSQL Database
  - Real-time subscriptions
  - Authentication & Authorization
  - For now we will not implement the Row Level Security (RLS) when it wil come in production then we will intriagte this.
  - Storage for file uploads

### Development Tools
- **ESLint** - Code Linting
- **Prettier** - Code Formatting
- **TypeScript** - Static Type Checking

## 🔌 API Architecture

### Authentication
- JWT tokens via Supabase Auth
- Role-based access control
- Session management

## ✨ Features

### Core Features
- 🔐 **Multi-level Authentication** with role-based access
- 👥 **Hierarchical User Management** with approval workflows
- 📊 **Dynamic Permission System** for granular access control
- 🎯 **Lead Assignment Pipeline** with tracking
- 📈 **Real-time Dashboard** with analytics
- 🔍 **Advanced Lead Search & Filtering**
- 📱 **Responsive Design** for all devices
- 🔔 **Real-time Notifications** for assignments and updates

## 🚀 Setup & Installation

### Prerequisites
- Node.js 18+ 
- npm or yarn
- Supabase account

### 1. Clone Repository
```bash
git clone <repository-url>
cd MaxPine_CRM
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Setup
Create `.env.local` file:
```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_APP_URL=http://localhost:5173
```

### 4. Database Setup
1. Create a new Supabase project
2. Run the database migration scripts
3. Set up Row Level Security policies
4. Configure authentication providers

## 🌍 Environment Configuration

Maxpine CRM supports separate environments for development and production. This ensures proper data isolation and security.

### Quick Start

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```

2. **For Development:**
   ```bash
   cp .env.development .env
   # Edit .env with your development Supabase credentials
   ```

3. **For Production:**
   ```bash
   cp .env.production .env
   # Edit .env with your production Supabase credentials
   ```

### Environment Files

- `.env.development` - Development environment configuration
- `.env.production` - Production environment configuration
- `.env` - Active environment file (created from above)

### Monorepo layout (`client/` + `Server/`)

- **`client/.env`** — only `VITE_*` keys (Vite reads from the `client/` folder). See [`client/.env.example`](client/.env.example).
- **`Server/.env`** — backend secrets and all non-`VITE_` variables. See [`Server/.env.example`](Server/.env.example).

If you maintain one **repo root** `.env`, split it into both files anytime:

```bash
npm run env:sync
```

The Server still loads **repo root** `.env` as a fallback if `Server/.env` is not found.

### Required Environment Variables

```env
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

### Supabase Project Setup

1. **Create Development Project:**
   - Go to [Supabase Dashboard](https://supabase.com/dashboard)
   - Create new project: `maxpine-crm-dev`
   - Get credentials from Settings > API

2. **Create Production Project:**
   - Create new project: `maxpine-crm-prod`
   - Use different region if needed
   - Get credentials from Settings > API

### Environment-Specific Commands

**Development:**
```bash
npm run dev              # Start development server
npm run build:dev        # Build for development
npm run db:push:dev      # Push migrations to dev database
npm run gen:types:dev    # Generate types for dev project
```

**Production:**
```bash
npm run build:prod       # Build for production
npm run db:push:prod     # Push migrations to prod database
npm run gen:types:prod   # Generate types for prod project
npm run preview:prod     # Preview production build
```

### Automated Deployment

Use the provided deployment scripts:

```bash
# Deploy to development
./scripts/deployment/deploy-dev.sh

# Deploy to production
./scripts/deployment/deploy-prod.sh
```

For detailed environment setup instructions, see [Environment Setup Guide](documentation/environment-setup.md).

### 5. Start Development Server
```bash
npm run dev
```

### 6. Create Initial Administrator

Use the provided script to create the first Administrator user (requires Supabase Service Role):

1) Ensure environment variables are available (from `.env` or shell env):
- `SUPABASE_URL` (or `VITE_SUPABASE_URL`)
- `SUPABASE_SERVICE_ROLE` (or `VITE_SUPABASE_SERVICE_ROLE`)

2) Run the script with your desired credentials:

PowerShell (Windows):
```powershell
npm run create:admin -- --email="admin@yourco.test" --password="StrongPass#2025" --name="Administrator"
```

### 7. Database and Functions (CLI)

- Push DB migrations:
```bash
npm run db:push
```

- Generate TypeScript types from your linked project (writes to `supabase/types/database.types.ts`):
```bash
npm run gen:types
```

macOS/Linux:
```bash
npm run create:admin -- --email="admin@yourco.test" --password="StrongPass#2025" --name="Administrator"
```

Notes:
- The script creates a Supabase Auth user (email confirmed) and upserts a profile into `public.users` with role `administrator`.
- It reads `VITE_SUPABASE_URL`/`VITE_SUPABASE_SERVICE_ROLE` from the environment; `.env` is supported via dotenv.

### 6. Create the first Administrator

Ensure Supabase environment variables are available (either in your shell or a `.env` file loaded by the script):

- VITE_SUPABASE_URL (or VITE_SUPABASE_URL)
- VITE_SUPABASE_SERVICE_ROLE (or VITE_SUPABASE_SERVICE_ROLE)

Then run:

```bash
npm run create:admin -- --email="test.admin@maxpine.test" --password="TestAdmin#2025" --name="Administrator"
```

Notes:
- The script is idempotent: if the auth user exists, it upserts the profile in `public.users` with role `administrator`.
- It uses the service role key server-side only; do not expose it in client code.

## 🔧 Development Workflow

### Code Standards
- Use TypeScript for all components and functions
- Follow React best practices and hooks
- Implement proper error handling
- Use semantic commit messages

### Git Workflow
```bash
# Feature development
git checkout -b feature/lead-assignment
git commit -m "feat: implement lead assignment functionality"
git push origin feature/lead-assignment
```

## 🔗 Custom Backend Server

The project includes a dedicated custom backend server for external API integrations, webhooks, and custom business logic located in the `Server/` directory. The React client lives in `client/`.

### Custom Backend Features
- **🔌 External API Integrations** - Google Ads, Meta Ads, LinkedIn Ads, X Ads, Calendly, Zapier
- **📊 Data Processing & Analytics** - Lead scoring, performance analytics, report generation
- **🔄 Automation & Workflows** - Lead assignment automation, email sequences, task automation
- **📧 Communication Services** - Email sending, SMS notifications, WhatsApp integration
- **🔐 Security & Compliance** - Data encryption, GDPR compliance, audit logging
- **📁 File Processing** - Document generation, PDF creation, image processing
- **💰 Payment Processing** - Stripe integration, PayPal webhooks, invoice generation
- **Webhook Handling** - Process incoming webhooks from various platforms
- **Database Integration** - Direct integration with Supabase for data storage
- **Error Handling** - Comprehensive error management and logging

### Quick Start (Custom Backend)
```bash
cd Server
npm install
npm run dev
```

### Deployment
- **Render** (Recommended for custom backend server)

See `Server/README.md` for detailed instructions.

## 🚀 Deployment

### Docker Deployment (Recommended)

#### Prerequisites
- Docker and Docker Compose installed
- Environment variables configured

#### Quick Start with Docker
```bash
# Copy environment variables
cp .env.example .env
# Edit .env with your actual values

# Build and start all services
docker-compose up --build

# Run in background
docker-compose up -d --build
```

#### Services Included
- **Web App**: `http://localhost:5173` (React CRM)
- **Custom Backend**: `http://localhost:3002` (External API integrations & webhooks)

#### Environment Variables
Create `.env` file with:
```env
# Main App
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_APP_URL=http://localhost:5173

# Custom Backend
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

### Production Build
```bash
npm run build
```

### Deployment Options
1. **Docker Compose** (Recommended - includes custom backend)
2. **Vercel** (React app only)
3. **Render** (Custom backend)
4. **AWS with Docker** (Production deployment)

## 🚀 Production Deployment Guide

### AWS EC2 Deployment with Custom Domain

This guide covers deploying Maxpine CRM to AWS EC2 with your own domain and SSL certificate.

#### Prerequisites
- AWS EC2 instance (Ubuntu/Amazon Linux)
- Domain name (e.g., rushclickmedia.com)
- Domain registrar access (Namecheap, GoDaddy, etc.)
- Docker and Docker Compose installed on EC2

#### Step 1: Domain DNS Configuration

**In your domain registrar (Namecheap, GoDaddy, etc.):**

1. **Get your EC2 public IP:**
   ```bash
   curl -s http://checkip.amazonaws.com
   ```

2. **Add DNS A records:**
   ```
   Type: A Record
   Host: @
   Value: YOUR_EC2_IP_ADDRESS
   TTL: Automatic

   Type: A Record
   Host: www
   Value: YOUR_EC2_IP_ADDRESS
   TTL: Automatic

   Type: A Record
   Host: api
   Value: YOUR_EC2_IP_ADDRESS
   TTL: Automatic
   ```

3. **Wait for DNS propagation** (5-60 minutes)
   - Check at: https://www.whatsmydns.net/

#### Step 2: AWS Security Group Configuration

**Ensure your EC2 Security Group allows:**
- **Port 22** (SSH) - for server access
- **Port 80** (HTTP) - for Let's Encrypt verification
- **Port 443** (HTTPS) - for secure traffic

#### Step 3: Environment Configuration

**Create `.env` file on your EC2 instance:**
```env
# =============================================================================
# APPLICATION CONFIGURATION
# =============================================================================

# Application URLs
VITE_APP_URL=https://rushclick-crm-zzn8.onrender.com
CORS_ORIGIN=https://rushclick-crm-zzn8.onrender.com

# =============================================================================
# SUPABASE CONFIGURATION (REQUIRED)
# =============================================================================

# Supabase Project URLs
VITE_SUPABASE_URL=https://your-project-ref.supabase.co

# Supabase API Keys
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key_here
VITE_SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# =============================================================================
# GOOGLE ADS API CONFIGURATION
# =============================================================================

# Google Ads API
VITE_GOOGLE_ADS_CLIENT_ID=your_google_ads_client_id
VITE_GOOGLE_ADS_CLIENT_SECRET=your_google_ads_client_secret
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_google_ads_developer_token

# Backend environment variables (for Server)
VITE_GOOGLE_ADS_CLIENT_ID=your_google_ads_client_id
VITE_GOOGLE_ADS_CLIENT_SECRET=your_google_ads_client_secret
VITE_GOOGLE_ADS_DEVELOPER_TOKEN=your_google_ads_developer_token

# =============================================================================
# META ADS API CONFIGURATION
# =============================================================================

VITE_META_ADS_CLIENT_ID=your_meta_ads_client_id
VITE_META_ADS_CLIENT_SECRET=your_meta_ads_client_secret

# Backend environment variables (for Server)
VITE_META_ADS_CLIENT_ID=your_meta_ads_client_id
VITE_META_ADS_CLIENT_SECRET=your_meta_ads_client_secret

# =============================================================================
# LINKEDIN ADS API CONFIGURATION
# =============================================================================

VITE_LINKEDIN_ADS_CLIENT_ID=your_linkedin_ads_client_id
VITE_LINKEDIN_ADS_CLIENT_SECRET=your_linkedin_ads_client_secret

# Backend environment variables (for Server)
VITE_LINKEDIN_ADS_CLIENT_ID=your_linkedin_ads_client_id
VITE_LINKEDIN_ADS_CLIENT_SECRET=your_linkedin_ads_client_secret

# =============================================================================
# X (TWITTER) ADS API CONFIGURATION
# =============================================================================

VITE_X_ADS_CLIENT_ID=your_x_ads_client_id
VITE_X_ADS_CLIENT_SECRET=your_x_ads_client_secret

# Backend environment variables (for Server)
VITE_X_ADS_CLIENT_ID=your_x_ads_client_id
VITE_X_ADS_CLIENT_SECRET=your_x_ads_client_secret

# =============================================================================
# FIREBASE CONFIGURATION
# =============================================================================

VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_firebase_auth_domain
VITE_FIREBASE_PROJECT_ID=your_firebase_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_firebase_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_firebase_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id

# =============================================================================
# BACKEND SERVER CONFIGURATION
# =============================================================================

# Server port (default: 3001)
PORT=3001

# Node environment
NODE_ENV=production
```

#### Step 4: Deploy Application

**On your EC2 instance:**
```bash
# Clone repository
git clone https://github.com/yourusername/MaxPine_CRM.git
cd MaxPine_CRM

# Create environment file
cp .env.example .env
# Edit .env with your actual values

# Deploy with Docker Compose
docker compose up --build -d

# Check if containers are running
docker compose ps
```

#### Step 5: SSL Certificate Setup (FREE with Let's Encrypt)

**Install Certbot:**
```bash
sudo apt update
sudo apt install certbot python3-certbot-nginx
```

**Get SSL certificate (ONE COMMAND!):**
```bash
sudo certbot --nginx -d rushclickmedia.com -d www.rushclickmedia.com -d api.rushclickmedia.com
```

**What Certbot does automatically:**
- ✅ Generates free SSL certificates
- ✅ Configures nginx for HTTPS
- ✅ Sets up automatic renewal
- ✅ Redirects HTTP to HTTPS

#### Step 6: Verify Deployment

**Your application will be live at:**
- **App & API**: `https://rushclick-crm-zzn8.onrender.com`
- **Webhooks**: `https://rushclick-crm-zzn8.onrender.com/webhook/`

**Test endpoints:**
```bash
# Test frontend/API
curl -I https://rushclick-crm-zzn8.onrender.com

# Test SSL certificate
openssl s_client -connect rushclick-crm-zzn8.onrender.com:443 -servername rushclick-crm-zzn8.onrender.com
```

#### Step 7: Maintenance Commands

**Update application:**
```bash
git pull origin main
docker compose down
docker compose up --build -d
```

**Check SSL certificate status:**
```bash
sudo certbot certificates
```

**Renew SSL certificate manually:**
```bash
sudo certbot renew
```

**View application logs:**
```bash
docker compose logs -f web
docker compose logs -f webhook
```

#### Architecture Overview

```
Internet → rushclickmedia.com (Frontend)
         → api.rushclickmedia.com (Backend API)
         → www.rushclickmedia.com (Frontend redirect)
```

**Services:**
- **Nginx**: Reverse proxy and static file serving
- **Web Container**: React frontend (port 80/443)
- **Webhook Container**: Node.js backend API (port 3001)

#### Troubleshooting

**Common issues:**

1. **DNS not propagating:**
   - Wait 24-48 hours maximum
   - Check DNS propagation: https://www.whatsmydns.net/

2. **SSL certificate fails:**
   - Ensure ports 80/443 are open
   - Check DNS points to correct IP
   - Verify domain ownership

3. **Port conflicts:**
   ```bash
   # Check what's using port 3001
   sudo lsof -i :3001
   
   # Stop conflicting services
   sudo docker compose down
   ```

4. **Disk space issues:**
   ```bash
   # Check disk usage
   df -h
   
   # Clean Docker cache
   sudo docker system prune -a --volumes -f
   ```

#### Security Best Practices

- ✅ **Free SSL certificates** with automatic renewal
- ✅ **HTTPS redirect** for all traffic
- ✅ **Security headers** configured in nginx
- ✅ **Environment variables** for sensitive data
- ✅ **Docker containers** for isolation
- ✅ **Regular updates** via git pull

#### Cost Breakdown

- **EC2 Instance**: $5-20/month (depending on size)
- **Domain**: $10-15/year
- **SSL Certificate**: $0 (Let's Encrypt)
- **Total**: ~$10-25/month

**Ready for production!** 🚀


**Ready to start building?** 🚀

This README provides a comprehensive foundation for your CRM lead management system. Each section can be expanded with more detailed implementation guides as you progress through development.
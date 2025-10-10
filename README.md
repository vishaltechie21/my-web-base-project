# 🚀 RushClick CRM - Lead Management System

A comprehensive Customer Relationship Management (CRM) system for lead management with hierarchical user roles and dynamic permissions, built with React.js, TypeScript, Vite, and Supabase.

## 📋 Table of Contents

- [System Overview](#system-overview)
- [User Hierarchy & Roles](#user-hierarchy--roles)
- [Lead Assignment Flow](#lead-assignment-flow)
- [Technical Stack](#technical-stack)
- [Database Schema](#database-schema)
- [API Architecture](#api-architecture)
- [Features](#features)
- [Project Structure](#project-structure)
- [Setup & Installation](#setup--installation)
- [Development Workflow](#development-workflow)
- [Deployment](#deployment)

## 🎯 System Overview

RushClick CRM is designed to manage leads through a multi-level hierarchical system where:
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
  - Edge Functions for custom logic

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
cd RushClick_CRM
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

- Deploy an Edge Function (requires Docker running):
```bash
npm run fn:deploy -- create_org_bundle
```

- Serve Edge Functions locally (all functions):
```bash
npm run fn:serve
```

Notes:
- Use `-- <function_folder_name>` after `fn:deploy` to specify which function to deploy.
- Ensure `supabase login` and `supabase link --project-ref <PROJECT_REF>` are completed before `gen:types`.
- For Edge Functions deploy/serve, Docker Desktop must be running.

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
npm run create:admin -- --email="test.admin@rushclick.test" --password="TestAdmin#2025" --name="Administrator"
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

The project includes a dedicated custom backend server for external API integrations, webhooks, and custom business logic located in the `custom-backend/` directory.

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
cd custom-backend
npm install
npm run dev
```

### Deployment
- **Render** (Recommended for custom backend server)

See `custom-backend/README.md` for detailed instructions.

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
4. **AWS with Docker**


**Ready to start building?** 🚀

This README provides a comprehensive foundation for your CRM lead management system. Each section can be expanded with more detailed implementation guides as you progress through development.
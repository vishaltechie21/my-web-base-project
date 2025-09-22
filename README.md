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
- **Super Admins** (Company Owners) manage their organizations
- **Sub Admins** (Department/Team Managers) handle specific teams
- **Users** (Sales Representatives) work with assigned leads

## 👥 User Hierarchy & Roles

```
Administrator (CRM Owner)
├── Super Admin (Company Owner)
│   ├── Sub Admin (Team Manager)
│   │   └── User (Sales Rep)
│   │   └── User (Sales Rep)
│   └── Sub Admin (Team Manager)
│       └── User (Sales Rep)
└── Super Admin (Company Owner)
    ├── Sub Admin (Team Manager)
    └── User (Sales Rep)
```

### Role Definitions

#### 🔑 Administrator (CRM Owner)
- **Full system access** and control
- Create and manage Super Admins
- Set dynamic permissions for all roles
- View all leads across the entire system
- System configuration and maintenance

#### 🏢 Super Admin (Company Owner)
- **Company-level management**
- Get lead From the multiple sources Like Google Ads, Meta and etc.
- Create and manage Sub Admins (with Administrator approval)
- Assign leads to Sub Admins
- Company-wide analytics and reporting
- User management within their organization

#### 👨‍💼 Sub Admin (Team Manager)
- **Team-level management**
- View leads assigned by Super Admin
- Create and manage Users (with Administrator approval)
- Assign leads to Users
- Team performance tracking
- Lead qualification and prioritization

#### 👤 User (Sales Representative)
- **Lead execution**
- View assigned leads
- Update lead status and information
- Communication tracking
- Personal performance metrics
- Lead conversion activities

## 🔄 Lead Assignment Flow

```
2. Super Admin Get lead from the multiple Add Sources Like, google Ads, Meta, CalBombar and etc
   ↓
3. Super Admin assigns leads to Sub Admin
   ↓
4. Sub Admin assigns leads to User
   ↓
5. User works on assigned leads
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

## 🚀 Deployment

### Production Build
```bash
npm run build
```

### Deployment Options
1. **Vercel** (Recommended for React apps)
2. **AWS with Docker**


**Ready to start building?** 🚀

This README provides a comprehensive foundation for your CRM lead management system. Each section can be expanded with more detailed implementation guides as you progress through development.
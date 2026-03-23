# Database Schema - Maxpine CRM

Complete documentation of the PostgreSQL database schema used by Maxpine CRM.

## Overview

The database is built on PostgreSQL with Supabase providing authentication and real-time capabilities. Schema is managed through 100+ migrations in `supabase/migrations/`.

**Core Principle**: Users are organized hierarchically with organization as the root, enabling multi-tenant CRM operations.

---

## Table Index

### Core CRM
- [users](#users) - Users and organizational hierarchy
- [leads](#leads) - Lead records from various sources
- [deals](#deals) - Sales opportunities
- [assignment_rules](#assignment_rules) - Lead auto-assignment logic

### Real Estate (Projects & Inventory)
- [projects](#projects) - Real estate projects
- [plots](#plots) - Individual plot units
- [blocks](#blocks) - Plot groupings within projects

### HR Management
- [employees](#employees) - Employee records and hierarchy
- [attendance](#attendance) - Attendance/biometric tracking
- [leave_management](#leave_management) - Leave requests and balances
- [performance](#performance) - Performance reviews
- [onboarding/offboarding](#onboarding-offboarding) - Employee lifecycle

### Integrations
- [tata_tele_config](#tata_tele_config) - Tata Teleservices setup
- [meta_webhook_config](#meta_webhook_config) - Meta/Facebook integration
- [payroll_integration](#payroll_integration) - Payroll system config
- [housing_configs](#housing_configs) - Housing.com sync config

### Activity & Timeline
- [notifications](#notifications) - User notifications
- [call_logs](#call_logs) - Phone call records
- [whatsapp_data](#whatsapp_data) - WhatsApp conversations
- [unit_timeline](#unit_timeline) - Activity timeline for plots

---

## Core Tables

### users

Stores user profiles, roles, and organizational hierarchy.

```sql
CREATE TABLE public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id),
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  phone text,
  role crm_role NOT NULL DEFAULT 'user',
  parent_id uuid REFERENCES public.users(id),
  status crm_user_status DEFAULT 'active',
  password text,
  profile_image_url text,
  -- Feature flags
  features text[] DEFAULT ARRAY[]::text[],
  lead_statuses text[] DEFAULT ARRAY[]::text[],
  -- Integration tokens
  organization_token text UNIQUE,
  callerdesk_token text,
  fcm_tokens text[] DEFAULT ARRAY[]::text[],
  -- HRMS fields
  employee_id text,
  designation text,
  department text,
  band text,
  reporting_manager_id uuid REFERENCES public.users(id),
  onboarding_status text,
  onboarding_date date,
  approved_by_id uuid REFERENCES public.users(id),
  is_approved boolean DEFAULT false,
  -- Preferences
  lead_preferences jsonb,
  permissions text[] DEFAULT ARRAY[]::text[],
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz
);

-- Enum: crm_role
-- Values: 'administrator', 'super_admin', 'sub_admin', 'user', 'hr', 'independent_agent'
```

**Key Concepts**:
- `parent_id`: Creates organization hierarchy (admin → managers → agents)
- `organization_token`: For public website lead capture
- `role`: Determines permissions and accessible features
- `features`: Array of feature flags (hrms, payment_integration, etc.)

**Relationships**:
- Manages many leads via assignment
- Parent/child users form hierarchy
- Referenced by: attendance, leave_management, performance, projects, plots

---

### leads

Lead records from CRM, ad platforms, and integrations.

```sql
CREATE TABLE public.leads (
  id text PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.users(id),
  title text,
  first_name text,
  last_name text,
  full_name text,
  email text,
  phone text,
  company text,
  -- Address
  street text,
  city text,
  state text,
  postal_code text,
  country text,
  -- CRM Status
  status text NOT NULL CHECK (status IN (
    'new', 'in_progress', 'qualified', 'open', 'closed_won', 'closed_lost'
  )),
  -- Assignment
  assigned_to uuid REFERENCES public.users(id),
  assignment_rule_id uuid REFERENCES public.assignment_rules(id),
  -- Lead Source
  source text, -- 'website', 'google_ads', 'facebook', 'whatsapp', 'email', 'manual', etc.
  -- Ad Platform Fields
  campaign_id text,
  campaign_name text,
  ad_group_id text,
  keyword text,
  -- Deal tracking
  deal_id text REFERENCES public.deals(id),
  expected_value numeric,
  probability_percent integer CHECK (probability_percent >= 0 AND probability_percent <= 100),
  -- Project/Plot interest
  interested_project_id uuid REFERENCES public.projects(id),
  interested_plot_ids uuid[],
  plot_hold_status text CHECK (plot_hold_status IN ('none', 'pending', 'approved', 'expired')),
  plot_hold_valid_till timestamptz,
  -- Activity
  last_activity_at timestamptz,
  phone_call_count integer DEFAULT 0,
  -- Extra fields
  description text,
  form_data jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz,
  -- Indexes
  UNIQUE(organization_id, id),
  INDEX idx_org_status,
  INDEX idx_assigned_to,
  INDEX idx_project_interest,
  INDEX idx_source
);
```

**Key Concepts**:
- **Status**: Classification of lead (new, in_progress, qualified, open, closed_won, closed_lost)
- **Source**: Where lead came from (website form, Google Ads, Facebook, WhatsApp, etc.)
- **Assignment**: Auto-assigned via assignment_rules or manually assigned to a user
- **Deal**: Links to opportunity/deal if converted

**Sample Status Flows**:
```
Website Lead: new → in_progress → qualified → (deal created)
Ad Platform: new → qualified → (contact for callback)
Customer: in_progress → open → closed_won
```

---

### deals

Sales opportunities and forecast.

```sql
CREATE TABLE public.deals (
  id text PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.users(id),
  name text NOT NULL,
  description text,
  organization_customer_id text,
  -- Stage tracking
  stage text NOT NULL, -- 'new', 'negotiation', 'presentation', 'contract', 'closed_won', 'closed_lost'
  close_probability_percent integer DEFAULT 50 CHECK (probability_percent BETWEEN 0 AND 100),
  expected_close_date date,
  actual_close_date date,
  -- Value
  expected_deal_value numeric DEFAULT 0.00,
  actual_deal_value numeric,
  currency text DEFAULT 'INR',
  -- Relationships
  primary_contact_email text,
  assigned_to uuid REFERENCES public.users(id),
  associated_leads text[],  -- Array of lead IDs
  -- Activity
  last_activity_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz,
  closed_reason text, -- 'won', 'lost', 'cancelled'
  lost_reason text
);
```

**Stages**:
- **new**: Created, not yet in discussion
- **negotiation**: Discussing with customer
- **presentation**: Demo/presentation done
- **contract**: Terms agreed, awaiting signature
- **closed_won**: Customer agreement finalized
- **closed_lost**: Lost to competitor or no decision

---

### assignment_rules

Business logic for auto-assigning leads.

```sql
CREATE TABLE public.assignment_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id),
  name text NOT NULL,
  description text,
  project_id uuid REFERENCES public.projects(id),
  -- Matching criteria
  source text[], -- Match if source IS in this list
  status text[], -- Match if status IS in this list
  city text[], -- Match if city IN this list
  -- Assignment logic
  assignment_method text NOT NULL CHECK (assignment_method IN ('round_robin', 'least_busy', 'direct', 'by_team')),
  assigned_to_user_id uuid REFERENCES public.users(id),
  assigned_to_team_id uuid, -- Future: team assignment
  -- Status
  is_active boolean DEFAULT true,
  priority integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz
);
```

**Assignment Methods**:
- **round_robin**: Distribute evenly to all agents
- **least_busy**: Assign to agent with fewest leads
- **direct**: Always assign to specified user
- **by_team**: Assign to specified team

**Example Usage**:
```sql
-- Route all website leads from Mumbai to Rahul
INSERT INTO assignment_rules VALUES (
  id,
  org_id,
  'Mumbai Website Leads',
  'Auto-assign website leads from Mumbai to Rahul',
  null,
  ARRAY['website'],
  ARRAY['new'],
  ARRAY['Mumbai'],
  'direct',
  rahul_user_id,
  ...
)
```

---

### assignments_timeline (Activity)

Activity timeline for sales process.

```sql
CREATE TABLE public.lead_timeline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL REFERENCES public.leads(id),
  event_type text NOT NULL CHECK (event_type IN (
    'created', 'status_changed', 'call_made', 'call_received',
    'email_sent', 'message_sent', 'note_added', 'assigned'
  )),
  actor_id uuid REFERENCES public.users(id),
  data jsonb, -- Event-specific data
  created_at timestamptz DEFAULT now()
);
```

---

## Real Estate Tables

### projects

Real estate projects.

```sql
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id),
  name text NOT NULL,
  description text,
  address text NOT NULL,
  number_of_plots integer NOT NULL,
  logo_url text,
  is_hidden boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz
);
```

---

### plots

Individual units within a project.

```sql
CREATE TABLE public.plots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id),
  plot_number text NOT NULL,
  -- Grid position (for visual display)
  grid_row integer NOT NULL CHECK (grid_row >= 0),
  grid_col integer NOT NULL CHECK (grid_col >= 0),
  block_id uuid REFERENCES public.blocks(id),
  -- Physical dimensions
  plot_size text, -- e.g., "1200 sq ft"
  unit_description text,
  -- Status & Ownership
  status plot_status NOT NULL DEFAULT 'available',
  -- 'available', 'sold', 'hold', 'strong_hold', 'registry', 'resell'
  sold_to text,
  sold_by text,
  sold_date date,
  registry_date date,
  expected_registry_date date,
  -- Pricing
  price numeric,
  -- Location detail
  location_issue_status text,
  --Relationships
  UNIQUE(project_id, plot_number),
  UNIQUE(project_id, grid_row, grid_col)
);
```

**Status Values**:
- **available**: Open for sale
- **sold**: Completed sale
- **hold**: Customer holding (pending confirmation)
- **strong_hold**: Confirmed hold
- **registry**: Registered with government
- **resell**: Previously sold, being resold

---

### blocks

Group plots within a project.

```sql
CREATE TABLE public.blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id),
  name text NOT NULL, -- e.g., "Block A", "Block B"
  description text,
  created_at timestamptz DEFAULT now(),
  UNIQUE(project_id, name)
);
```

---

## HR Tables

### employees

Employee records (extends users table).

```sql
-- Fields in users table:
-- employee_id, designation, department, band, reporting_manager_id,
-- onboarding_status, onboarding_date, approved_by_id, is_approved

-- Additional tables:
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.users(id),
  date date NOT NULL,
  check_in_time time,
  check_out_time time,
  status text CHECK (status IN ('present', 'absent', 'half_day', 'leave')),
  created_at timestamptz,
  UNIQUE(employee_id, date)
);

CREATE TABLE public.leave_management (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.users(id),
  leave_type text NOT NULL, -- 'sick', 'casual', 'earned', 'maternity', etc.
  date_from date NOT NULL,
  date_to date NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by uuid REFERENCES public.users(id),
  reason text,
  created_at timestamptz,
  updated_at timestamptz
);

CREATE TABLE public.performance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.users(id),
  reviewer_id uuid NOT NULL REFERENCES public.users(id),
  rating integer CHECK (rating >= 1 AND rating <= 5),
  comments text,
  period_from date NOT NULL,
  period_to date NOT NULL,
  created_at timestamptz
);

CREATE TABLE public.hrms_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emp_id uuid NOT NULL REFERENCES public.users(id),
  document_type text NOT NULL,  -- 'resume', 'offer', 'id_proof', etc.
  file_url text,
  file_data bytea,
  created_at timestamptz
);
```

---

## Integration Tables

### tata_tele_config

Tata Teleservices integration.

```sql
CREATE TABLE public.organization_tata_tele_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id),
  integration_key text,
  api_key text,
  agent_id text,
  agent_password text,
  is_active boolean DEFAULT false,
  calling_platform text CHECK (calling_platform IN ('tata_tele', 'callerdesk')),
  created_at timestamptz,
  updated_at timestamptz,
  UNIQUE(organization_id, calling_platform)
);
```

### meta_webhook_config

Meta/Facebook integration configuration.

```sql
CREATE TABLE public.meta_webhook_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  page_id text,
  platform text CHECK (platform IN ('facebook_leads', 'meta_ads')),
  access_token text,
  webhook_url text,
  is_active boolean DEFAULT true,
  created_at timestamptz,
  updated_at timestamptz
);
```

### google_ads_management

Google Ads account management.

```sql
CREATE TABLE public.google_ads_management (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id),
  customer_id text,
  access_token text,
  refresh_token text,
  is_active boolean DEFAULT true,
  last_sync_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
```

---

## Data Relationships Diagram

```
users (root)
├── parent_id → users (hierarchy)
├── leads (assigned_to)
├── projects (organization_id)
│   └── plots
│       ├── leads (interested_plot_ids)
│       └── blocks
├── deals (assigned_to)
├── assignment_rules
├── attendance (employee_id)
├── leave_management (employee_id)
└── performance (employee_id, reviewer_id)

leads
├── assigned_to → users
├── organization_id → users
├── assignment_rule_id → assignment_rules
├── interested_project_id → projects
├── interested_plot_ids → plots[]
└── deal_id → deals
```

---

## Common Queries

### Get organization with all users
```sql
SELECT u.* FROM users u
WHERE u.parent_id IS NULL OR u.id = '<org_id>';
```

### Get open leads for a user
```sql
SELECT * FROM leads
WHERE assigned_to = '<user_id>'
AND status IN ('new', 'in_progress', 'qualified');
```

### Get leads by assignment rule
```sql
SELECT l.* FROM leads l
JOIN assignment_rules ar ON ar.id = l.assignment_rule_id
WHERE ar.organization_id = '<org_id>'
AND ar.is_active = true;
```

### Get plot status summary for a project
```sql
SELECT
  status,
  COUNT(*) as count
FROM plots
WHERE project_id = '<project_id>'
GROUP BY status;
```

### Get employee with manager name
```sql
SELECT
  e.id, e.name, e.designation,
  m.name as manager_name
FROM users e
LEFT JOIN users m ON e.reporting_manager_id = m.id
WHERE e. department = 'Sales';
```

---

## Migrations Overview

Migration files are in `supabase/migrations/` numbered **001** to **104**.

### By Phase

**Phase 1 (001-010)**: Core tables
- Users, leads, roles, permissions, notifications

**Phase 2 (011-040)**: Integration configs
- Tata Tele, Meta, Google Ads, WhatsApp

**Phase 3 (041-060)**: HRMS
- Employees, attendance, leave, performance, onboarding

**Phase 4 (061-085)**: Real estate & extensions
- Projects, plots, blocks, assignments, quotations

**Phase 5 (086-104)**: Features & refining
- Channel partners, dealers, subscriptions, feedback, webhooks

---

## Performance Considerations

### Indexes
- Leads indexed on: `organization_id`, `status`, `assigned_to`, `source`
- Users indexed on: `role`, `parent_id`, `status`
- Plots indexed on: `project_id`, `status`, `grid position`
- All foreign keys auto-indexed

### RLS Policy
*Note: RLS is not yet fully implemented. Planned for security hardening.*

### Partitioning
*Large tables (leads, attendance) could benefit from date-based partitioning in future.*

---

## Environment Setup

### Initialize Database

```bash
# Using Supabase CLI
supabase up

# Or manually apply migrations in order
psql -d <database_url> -f supabase/migrations/001_create_users_table.sql
psql -d <database_url> -f supabase/migrations/002_create_leads_table.sql
# ... etc
```

### Local Development

```bash
# Start Supabase locally
supabase start

# View schema
supabase db list

# Design entities in editor
supabase studio
```

---

## Maintenance

### Backup
```bash
# Export entire database
pg_dump <database_url> > backup.sql

# Export single table
pg_dump <database_url> -t leads > leads_backup.sql
```

### Monitoring
- Monitor table sizes: Check for tables >1GB
- Unused indexes: Query pg_stat_user_indexes
- Slow queries: Enable query logging

---

## Future Improvements

- [ ] Implement Row-Level Security (RLS) for multi-tenant isolation
- [ ] Add soft deletes (is_deleted flag) for audit trail
- [ ] Partition leads and activity tables by date
- [ ] Add full-text search on leads.description and full_name
- [ ] Archive old call_logs and activity to archive schema
- [ ] Implement audit logging for compliance


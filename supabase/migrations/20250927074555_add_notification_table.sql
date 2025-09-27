
-- Enhanced notification system for RushClick CRM
-- Supports hierarchical user structure and lead management workflow

do $$
begin
  if not exists (select 1 from pg_type where typname = 'crm_notification_type') then
    create type public.crm_notification_type as enum (
        'lead_assigned',      -- When a lead is assigned to a user
        'lead_updated',       -- When lead status/info changes
        'lead_created',       -- When new lead is imported/created
        'user_created',       -- When new user is added to hierarchy
        'user_approved',      -- When user creation is approved
        'permission_granted', -- When permissions are granted
        'system_alert',       -- System-wide alerts
        'integration_sync',   -- Ad platform sync notifications
        'task_reminder',      -- Task/activity reminders
        'message'             -- General messages
    );
  end if;
end$$;

-- Priority enum for notification importance
do $$
begin
  if not exists (select 1 from pg_type where typname = 'crm_notification_priority') then
    create type public.crm_notification_priority as enum ('low', 'normal', 'high', 'urgent');
  end if;
end$$;

-- Delivery status enum
do $$
begin
  if not exists (select 1 from pg_type where typname = 'crm_notification_delivery_status') then
    create type public.crm_notification_delivery_status as enum ('pending', 'sent', 'failed', 'delivered');
  end if;
end$$;

create table if not exists public.notification (
    id serial primary key,  -- Fixed typo: primiary -> primary
    user_id uuid not null references public.users(id) on delete cascade,
    title text not null,
    body text not null,
    type public.crm_notification_type not null,  -- Made NOT NULL
    priority public.crm_notification_priority not null default 'normal',
    read boolean not null default false,
    read_at timestamptz null,
    send_at timestamptz null,
    created_at timestamptz not null default now(),
    
    -- CRM-specific fields
    lead_id text null references public.leads(id) on delete cascade,  -- Link to leads
    organization_id uuid null references public.users(id) on delete cascade,  -- Organization scope
    action_type text null,  -- 'lead_assigned', 'lead_updated', 'user_created', etc.
    metadata jsonb default '{}',  -- Additional data like old/new values, etc.
    
    -- Notification delivery
    channels text[] default array['in_app']::text[],  -- 'in_app', 'email', 'sms'
    sent_at timestamptz null,  -- When actually sent
    delivery_status public.crm_notification_delivery_status not null default 'pending'
);

-- Add indexes for performance
create index if not exists idx_notification_user_id on public.notification(user_id);
create index if not exists idx_notification_organization_id on public.notification(organization_id);
create index if not exists idx_notification_lead_id on public.notification(lead_id);
create index if not exists idx_notification_type on public.notification(type);
create index if not exists idx_notification_read on public.notification(read);
create index if not exists idx_notification_created_at on public.notification(created_at);
create index if not exists idx_notification_priority on public.notification(priority);
create index if not exists idx_notification_delivery_status on public.notification(delivery_status);
-- Migration: create unit_release_requests table for managing agent release requests
-- Guidelines: no triggers, RPCs, or Supabase-specific functions per project rules

do $$
begin
  if not exists (
    select 1
    from pg_type
    where typname = 'unit_release_request_status'
      and pg_type.typnamespace = 'public'::regnamespace
  ) then
    create type public.unit_release_request_status as enum (
      'requested',
      'approved',
      'rejected',
      'cancelled'
    );
  end if;
end
$$;

create table if not exists public.unit_release_requests (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid not null references public.plots(id) on delete cascade,
  lead_id text not null references public.leads(id) on delete cascade,
  organization_id uuid not null references public.users(id) on delete cascade,
  requested_by uuid not null references public.users(id) on delete cascade,
  requested_at timestamptz not null default timezone('utc', now()),
  status public.unit_release_request_status not null default 'requested',
  reason text not null,
  new_lead_id text references public.leads(id) on delete set null,
  decided_by uuid references public.users(id) on delete set null,
  decided_at timestamptz,
  decision_notes text,
  hold_status_snapshot text,
  hold_valid_till_snapshot timestamptz,
  hold_by_snapshot text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists unit_release_requests_plot_idx on public.unit_release_requests(plot_id);
create index if not exists unit_release_requests_lead_idx on public.unit_release_requests(lead_id);
create index if not exists unit_release_requests_requested_by_idx on public.unit_release_requests(requested_by);
create index if not exists unit_release_requests_status_idx on public.unit_release_requests(status);

create unique index if not exists unit_release_requests_one_open_per_plot_idx
  on public.unit_release_requests(plot_id)
  where status = 'requested';



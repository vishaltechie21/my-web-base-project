begin;

-- Add multiple columns to leads table
alter table public.leads
  add column if not exists project_interested text,
  add column if not exists subsource text,
  add column if not exists time time,
  add column if not exists date date,
  add column if not exists number_of_visitor integer;

-- Add indexes for better query performance
create index if not exists leads_project_interested_idx on public.leads (project_interested);
create index if not exists leads_subsource_idx on public.leads (subsource);
create index if not exists leads_date_idx on public.leads (date);
create index if not exists leads_time_idx on public.leads (time);
create index if not exists leads_number_of_visitor_idx on public.leads (number_of_visitor);

-- Add comments to document the columns
comment on column public.leads.project_interested is 'Project that the lead is interested in (e.g., RushClick Group, Anugrah Homes, etc.)';
comment on column public.leads.subsource is 'Sub-source of the lead (e.g., Contact Us Form, Site Visite Form, Wesite Popup, etc.)';
comment on column public.leads.time is 'Time when the client will visit the site';
comment on column public.leads.date is 'Date when the client will visit the site';
comment on column public.leads.number_of_visitor is 'Number of visitors associated with this lead';

commit;

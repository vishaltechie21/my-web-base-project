

begin;

alter table public.leads
  add column if not exists subject text,
  add column if not exists message text,
  add column if not exists area_in_yards text,
  add column if not exists location text;

commit;
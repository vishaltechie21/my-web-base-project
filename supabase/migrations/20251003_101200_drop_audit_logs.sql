-- Drop audit_logs table as it's not required
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'audit_logs'
  ) then
    drop table public.audit_logs cascade;
  end if;
end$$;



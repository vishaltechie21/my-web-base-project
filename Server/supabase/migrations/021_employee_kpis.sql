create table public.employee_kpis (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  kpi_template_id uuid not null,
  period text not null,
  target_value numeric(12, 2) not null,
  actual_value numeric(12, 2) null,
  achievement_percentage numeric GENERATED ALWAYS as (
    case
      when (target_value > (0)::numeric) then (
        (
          COALESCE(actual_value, (0)::numeric) / target_value
        ) * (100)::numeric
      )
      else (0)::numeric
    end
  ) STORED (5, 2) null,
  status public.kpi_status not null default 'on_track'::kpi_status,
  notes text null,
  evaluated_by uuid not null,
  evaluated_at timestamp with time zone not null default now(),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint employee_kpis_pkey primary key (id),
  constraint employee_kpis_user_id_kpi_template_id_period_key unique (user_id, kpi_template_id, period),
  constraint employee_kpis_evaluated_by_fkey foreign KEY (evaluated_by) references users (id) on delete RESTRICT,
  constraint employee_kpis_kpi_template_id_fkey foreign KEY (kpi_template_id) references kpi_templates (id) on delete RESTRICT,
  constraint employee_kpis_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_employee_kpis_user_id on public.employee_kpis using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_employee_kpis_kpi_template_id on public.employee_kpis using btree (kpi_template_id) TABLESPACE pg_default;

create index IF not exists idx_employee_kpis_period on public.employee_kpis using btree (period) TABLESPACE pg_default;

create index IF not exists idx_employee_kpis_status on public.employee_kpis using btree (status) TABLESPACE pg_default;

create index IF not exists idx_employee_kpis_user_period on public.employee_kpis using btree (user_id, period) TABLESPACE pg_default;

create trigger trg_employee_kpis_touch_updated_at BEFORE
update on employee_kpis for EACH row
execute FUNCTION fn_touch_updated_at ();
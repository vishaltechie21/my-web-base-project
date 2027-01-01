create table public.whatsapp_workflow_steps (
  id uuid not null default gen_random_uuid (),
  workflow_id uuid null,
  template_name text not null,
  step_order integer not null,
  delay_minutes integer null default 0,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint whatsapp_workflow_steps_pkey primary key (id),
  constraint whatsapp_workflow_steps_workflow_id_fkey foreign KEY (workflow_id) references whatsapp_workflows (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_workflow_steps_workflow_id on public.whatsapp_workflow_steps using btree (workflow_id) TABLESPACE pg_default;
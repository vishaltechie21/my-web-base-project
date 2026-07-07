create table IF NOT exists public.call_logs (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  lead_id text null,
  agent_id uuid null,
  smartflo_call_id text not null,
  call_type text not null,
  caller_number text null,
  called_number text null,
  call_status text not null,
  call_duration integer null default 0,
  call_start_time timestamp with time zone null,
  call_end_time timestamp with time zone null,
  recording_url text null,
  call_outcome text null,
  notes text null,
  created_at timestamp with time zone null default now(),
  tata_agent_id text null,
  tata_agent_name text null,
  tata_agent_number text null,
  calling_platform text null default 'tata_tele'::text,
  webhook_metadata jsonb null,
  description text null,
  rating integer null,
  constraint call_logs_pkey primary key (id),
  constraint call_logs_agent_id_fkey foreign KEY (agent_id) references users (id),
  constraint call_logs_lead_id_fkey foreign KEY (lead_id) references leads (id),
  constraint call_logs_organization_id_fkey foreign KEY (organization_id) references users (id),
  constraint call_logs_calling_platform_check check (
    (
      calling_platform = any (
        array[
          'tata_tele'::text,
          'callerdesk'::text,
          'ivrwale'::text
        ]
      )
    )
  ),
  constraint call_logs_call_outcome_check check (
    (
      call_outcome = any (
        array[
          'interested'::text,
          'not_interested'::text,
          'callback_requested'::text,
          'wrong_number'::text,
          'no_response'::text,
          'other'::text
        ]
      )
    )
  ),
  constraint call_logs_call_status_check check (
    (
      call_status = any (
        array[
          'initiated'::text,
          'ringing'::text,
          'answered'::text,
          'completed'::text,
          'failed'::text,
          'busy'::text,
          'no_answer'::text,
          'missed'::text
        ]
      )
    )
  ),
  constraint call_logs_call_type_check check (
    (
      call_type = any (array['inbound'::text, 'outbound'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_call_logs_organization_id on public.call_logs using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_call_logs_agent_id on public.call_logs using btree (agent_id) TABLESPACE pg_default;

create index IF not exists idx_call_logs_lead_id on public.call_logs using btree (lead_id) TABLESPACE pg_default;

create index IF not exists idx_call_logs_call_status on public.call_logs using btree (call_status) TABLESPACE pg_default;

create index IF not exists idx_call_logs_call_type on public.call_logs using btree (call_type) TABLESPACE pg_default;

create index IF not exists idx_call_logs_created_at on public.call_logs using btree (created_at) TABLESPACE pg_default;

create index IF not exists idx_call_logs_smartflo_call_id on public.call_logs using btree (smartflo_call_id) TABLESPACE pg_default;

create index IF not exists idx_call_logs_calling_platform on public.call_logs using btree (calling_platform) TABLESPACE pg_default;

create index IF not exists idx_call_logs_webhook_metadata on public.call_logs using gin (webhook_metadata) TABLESPACE pg_default;
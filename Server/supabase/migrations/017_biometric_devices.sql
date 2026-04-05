create table public.biometric_devices (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  device_name text not null,
  device_id text not null,
  device_type text not null,
  api_endpoint text null,
  api_key text null,
  location text not null,
  is_active boolean not null default true,
  last_sync_at timestamp with time zone null,
  sync_frequency text not null default 'daily'::text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint biometric_devices_pkey primary key (id),
  constraint biometric_devices_device_id_key unique (device_id),
  constraint biometric_devices_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint biometric_devices_sync_frequency_check check (
    (
      sync_frequency = any (
        array['realtime'::text, 'hourly'::text, 'daily'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_biometric_devices_organization_id on public.biometric_devices using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_biometric_devices_device_id on public.biometric_devices using btree (device_id) TABLESPACE pg_default;

create index IF not exists idx_biometric_devices_is_active on public.biometric_devices using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_biometric_devices_device_type on public.biometric_devices using btree (device_type) TABLESPACE pg_default;

create trigger trg_biometric_devices_touch_updated_at BEFORE
update on biometric_devices for EACH row
execute FUNCTION fn_touch_updated_at ();
create table public.unit_release_requests (
  id uuid not null default gen_random_uuid (),
  plot_id uuid not null,
  lead_id text not null,
  organization_id uuid not null,
  requested_by uuid not null,
  requested_at timestamp with time zone not null default timezone ('utc'::text, now()),
  status public.unit_release_request_status not null default 'requested'::unit_release_request_status,
  reason text not null,
  new_lead_id text null,
  decided_by uuid null,
  decided_at timestamp with time zone null,
  decision_notes text null,
  hold_status_snapshot text null,
  hold_valid_till_snapshot timestamp with time zone null,
  hold_by_snapshot text null,
  created_at timestamp with time zone not null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone ('utc'::text, now()),
  constraint unit_release_requests_pkey primary key (id),
  constraint unit_release_requests_lead_id_fkey foreign KEY (lead_id) references leads (id) on delete CASCADE,
  constraint unit_release_requests_new_lead_id_fkey foreign KEY (new_lead_id) references leads (id) on delete set null,
  constraint unit_release_requests_decided_by_fkey foreign KEY (decided_by) references users (id) on delete set null,
  constraint unit_release_requests_plot_id_fkey foreign KEY (plot_id) references plots (id) on delete CASCADE,
  constraint unit_release_requests_requested_by_fkey foreign KEY (requested_by) references users (id) on delete CASCADE,
  constraint unit_release_requests_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists unit_release_requests_plot_idx on public.unit_release_requests using btree (plot_id) TABLESPACE pg_default;

create index IF not exists unit_release_requests_lead_idx on public.unit_release_requests using btree (lead_id) TABLESPACE pg_default;

create index IF not exists unit_release_requests_requested_by_idx on public.unit_release_requests using btree (requested_by) TABLESPACE pg_default;

create index IF not exists unit_release_requests_status_idx on public.unit_release_requests using btree (status) TABLESPACE pg_default;

create unique INDEX IF not exists unit_release_requests_one_open_per_plot_idx on public.unit_release_requests using btree (plot_id) TABLESPACE pg_default
where
  (status = 'requested'::unit_release_request_status);
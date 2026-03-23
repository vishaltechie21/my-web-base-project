create table public.notices (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null,
  author_id uuid not null,
  title text not null,
  content text not null,
  priority text not null default 'medium'::text,
  is_active boolean not null default true,
  expires_at timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint notices_pkey primary key (id),
  constraint notices_author_id_fkey foreign KEY (author_id) references users (id) on delete CASCADE,
  constraint notices_organization_id_fkey foreign KEY (organization_id) references users (id) on delete CASCADE,
  constraint notices_priority_check check (
    (
      priority = any (array['low'::text, 'medium'::text, 'high'::text])
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_notices_organization_id on public.notices using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_notices_is_active on public.notices using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_notices_created_at on public.notices using btree (created_at desc) TABLESPACE pg_default;
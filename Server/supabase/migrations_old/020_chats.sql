create table public.chats (
  id uuid not null default gen_random_uuid (),
  property_id uuid null,
  buyer_id uuid null,
  seller_id uuid null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint chats_pkey primary key (id)
) TABLESPACE pg_default;

create index IF not exists idx_chats_buyer_id on public.chats using btree (buyer_id) TABLESPACE pg_default;

create index IF not exists idx_chats_seller_id on public.chats using btree (seller_id) TABLESPACE pg_default;
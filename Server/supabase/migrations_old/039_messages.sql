create table public.messages (
  id uuid not null default gen_random_uuid (),
  chat_id uuid null,
  sender_id uuid null,
  content text not null,
  is_read boolean null default false,
  created_at timestamp with time zone null default now(),
  constraint messages_pkey primary key (id),
  constraint messages_chat_id_fkey foreign KEY (chat_id) references chats (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_messages_chat_id on public.messages using btree (chat_id) TABLESPACE pg_default;
create table public.timeline_notes (
  id uuid not null default gen_random_uuid (),
  event_id uuid not null,
  content text not null,
  created_by uuid not null,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  is_private boolean null default false,
  constraint timeline_notes_pkey primary key (id),
  constraint timeline_notes_created_by_fkey foreign KEY (created_by) references users (id) on delete CASCADE,
  constraint timeline_notes_event_id_fkey foreign KEY (event_id) references timeline_events (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_timeline_notes_event_id on public.timeline_notes using btree (event_id) TABLESPACE pg_default;

create index IF not exists idx_timeline_notes_created_by on public.timeline_notes using btree (created_by) TABLESPACE pg_default;

create index IF not exists idx_timeline_notes_created_at on public.timeline_notes using btree (created_at desc) TABLESPACE pg_default;

create trigger update_timeline_notes_updated_at BEFORE
update on timeline_notes for EACH row
execute FUNCTION update_updated_at_column ();
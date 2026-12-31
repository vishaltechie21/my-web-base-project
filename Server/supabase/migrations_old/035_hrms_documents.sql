create table public.hrms_documents (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  document_type public.hrms_document_type not null,
  title text not null,
  file_path text null,
  file_name text not null,
  file_size bigint not null,
  mime_type text not null,
  uploaded_by uuid not null,
  is_confidential boolean not null default false,
  expiry_date date null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  file_data text null,
  constraint hrms_documents_pkey primary key (id),
  constraint hrms_documents_uploaded_by_fkey foreign KEY (uploaded_by) references users (id) on delete RESTRICT,
  constraint hrms_documents_user_id_fkey foreign KEY (user_id) references users (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_hrms_documents_user_id on public.hrms_documents using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_hrms_documents_document_type on public.hrms_documents using btree (document_type) TABLESPACE pg_default;

create index IF not exists idx_hrms_documents_user_type on public.hrms_documents using btree (user_id, document_type) TABLESPACE pg_default;

create index IF not exists idx_hrms_documents_uploaded_by on public.hrms_documents using btree (uploaded_by) TABLESPACE pg_default;

create index IF not exists idx_hrms_documents_expiry_date on public.hrms_documents using btree (expiry_date) TABLESPACE pg_default
where
  (expiry_date is not null);

create index IF not exists idx_hrms_documents_is_confidential on public.hrms_documents using btree (is_confidential) TABLESPACE pg_default
where
  (is_confidential = true);

create index IF not exists idx_hrms_documents_created_at on public.hrms_documents using btree (created_at desc) TABLESPACE pg_default;

create trigger trg_hrms_documents_touch_updated_at BEFORE
update on hrms_documents for EACH row
execute FUNCTION fn_touch_updated_at ();
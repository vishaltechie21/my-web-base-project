create table public.financial_transactions (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  related_person_id uuid null,
  property_id uuid null,
  type text not null,
  amount numeric(15, 2) not null,
  status text not null default 'pending'::text,
  transaction_date timestamp with time zone null default now(),
  description text null,
  created_at timestamp with time zone null default now(),
  constraint financial_transactions_pkey primary key (id),
  constraint financial_transactions_property_id_fkey foreign KEY (property_id) references properties (id) on delete set null,
  constraint financial_transactions_status_check check (
    (
      status = any (
        array[
          'completed'::text,
          'pending'::text,
          'overdue'::text,
          'failed'::text,
          'cancelled'::text,
          'paid'::text
        ]
      )
    )
  ),
  constraint financial_transactions_type_check check (
    (
      type = any (
        array[
          'sale'::text,
          'rent'::text,
          'request'::text,
          'payout'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_financial_transactions_user_id on public.financial_transactions using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_financial_transactions_type on public.financial_transactions using btree (type) TABLESPACE pg_default;

create index IF not exists idx_financial_transactions_status on public.financial_transactions using btree (status) TABLESPACE pg_default;

create index IF not exists idx_financial_transactions_property_id on public.financial_transactions using btree (property_id) TABLESPACE pg_default;
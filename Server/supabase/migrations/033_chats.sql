-- 033_chats.sql
-- CRM: table chats

BEGIN;

CREATE TABLE IF NOT EXISTS public.chats (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  property_id uuid,
  buyer_id uuid,
  seller_id uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT chats_pkey PRIMARY KEY (id),
  CONSTRAINT chats_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chats_buyer_id ON public.chats (buyer_id);
CREATE INDEX IF NOT EXISTS idx_chats_seller_id ON public.chats (seller_id);

COMMIT;

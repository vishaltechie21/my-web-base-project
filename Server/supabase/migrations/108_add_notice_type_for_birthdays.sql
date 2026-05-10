ALTER TABLE public.notices
ADD COLUMN IF NOT EXISTS notice_type text NOT NULL DEFAULT 'notice';

ALTER TABLE public.notices
ADD COLUMN IF NOT EXISTS celebrant_name text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'notices_notice_type_check'
  ) THEN
    ALTER TABLE public.notices
    ADD CONSTRAINT notices_notice_type_check
    CHECK (notice_type IN ('notice', 'birthday'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_notices_notice_type
ON public.notices(notice_type);

ALTER TABLE notices ADD COLUMN image_url TEXT;

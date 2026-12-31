-- 105_peer_ratings.sql
-- HRMS: table peer_ratings

BEGIN;

CREATE TABLE IF NOT EXISTS public.peer_ratings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rater_id uuid NOT NULL,
  rating numeric(2,1) NOT NULL,
  comments text,
  period text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT peer_ratings_pkey PRIMARY KEY (id),
  CONSTRAINT peer_ratings_user_id_rater_id_period_key UNIQUE (user_id, rater_id, period),
  CONSTRAINT peer_ratings_rating_check CHECK (rating >= 0 AND rating <= 5),
  CONSTRAINT peer_ratings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT peer_ratings_rater_id_fkey FOREIGN KEY (rater_id) REFERENCES public.users(id) ON DELETE CASCADE
);

ALTER TABLE public.peer_ratings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.peer_ratings FROM anon, authenticated;
GRANT ALL ON public.peer_ratings TO service_role;

COMMIT;

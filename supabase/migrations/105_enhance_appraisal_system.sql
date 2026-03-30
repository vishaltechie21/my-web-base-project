-- Migration 105: Enhance appraisal system with AI and HR decision fields
-- This extends the existing appraisals table from migration 052

-- 1) Add new columns to public.appraisals table
ALTER TABLE public.appraisals 
ADD COLUMN IF NOT EXISTS performance_score numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS attendance_score numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS culture_score numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_overall_score numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_suggested_increment_min numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_suggested_increment_max numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_strengths text[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS ai_weaknesses text[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS hr_rating integer NULL CHECK (hr_rating >= 1 AND hr_rating <= 5),
ADD COLUMN IF NOT EXISTS hr_increment_percentage numeric(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS hr_bonus_amount numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS hr_promotion_toggle boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS hr_remarks text NULL,
ADD COLUMN IF NOT EXISTS salary_before numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS salary_after numeric(12, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS is_final_approved boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.users(id),
ADD COLUMN IF NOT EXISTS approved_at timestamptz NULL;

-- 2) Create peer_ratings table for appraisal metrics
CREATE TABLE IF NOT EXISTS public.peer_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comments text NULL,
  period text NOT NULL, -- e.g. "2024-Q1"
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  -- Prevent multiple ratings from the same peer for the same period
  UNIQUE(user_id, rater_id, period)
);

-- 3) Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_peer_ratings_user_id ON public.peer_ratings(user_id);
CREATE INDEX IF NOT EXISTS idx_peer_ratings_period ON public.peer_ratings(period);

-- 4) Add comment
COMMENT ON TABLE public.peer_ratings IS 'Peer-to-peer ratings for performance appraisal system';
COMMENT ON COLUMN public.appraisals.ai_overall_score IS 'AI calculated score (0-100) based on metrics';

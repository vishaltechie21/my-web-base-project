-- ================================
-- Departments Table (Simple Version)
-- ================================

CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  name text NOT NULL UNIQUE,
  description text,

  -- Only calling & non_calling (hybrid removed)
  department_type text NOT NULL DEFAULT 'non_calling'
    CHECK (department_type IN ('calling', 'non_calling')),

  role_category text DEFAULT 'other'
    CHECK (role_category IN ('manager', 'hr', 'other')),

  capacity integer DEFAULT 0 CHECK (capacity >= 0),
  current_strength integer DEFAULT 0 CHECK (current_strength >= 0),

  is_active boolean DEFAULT true,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
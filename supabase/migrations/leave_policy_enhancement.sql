-- Leave Policy Enhancement Migration
-- Run this in the Supabase SQL Editor

ALTER TABLE leave_types
  ADD COLUMN IF NOT EXISTS max_carry_forward_days INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_encashable BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS probation_eligible BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS probation_months_required INTEGER DEFAULT 0;

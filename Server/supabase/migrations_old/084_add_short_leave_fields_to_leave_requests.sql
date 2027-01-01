-- Migration: Add short leave columns to leave_requests table
-- Adds columns to support short leave date, start time, hours, and status.

ALTER TABLE public.leave_requests 
  ADD COLUMN IF NOT EXISTS is_short_leave boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sl_date date DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS sl_start_time varchar(10) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS sl_hours numeric(4,2) DEFAULT NULL;

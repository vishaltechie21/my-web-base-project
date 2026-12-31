-- Migration: Add enquiry_count column to leads table
-- Description: Adds a counter to track total number of enquiries for each lead
-- Table: leads

-- Step 1: Add enquiry_count column to leads table
alter table public.leads
add column if not exists enquiry_count integer not null default 1;

-- Step 2: Ensure existing leads have valid enquiry_count
update public.leads
set enquiry_count = 1
where enquiry_count is null or enquiry_count < 1;

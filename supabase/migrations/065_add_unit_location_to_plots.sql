-- Migration: add unit_location column to plots for storing landmark/context info
-- Follows RushClick CRM guidelines (no destructive changes, backwards compatible)

alter table public.plots
add column if not exists unit_location text;

comment on column public.plots.unit_location is
  'Describes nearby landmarks or access directions for a unit (e.g., near 30ft road)';


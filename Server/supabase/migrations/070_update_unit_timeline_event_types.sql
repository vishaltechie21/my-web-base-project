-- Migration: extend unit timeline event types with release events
-- Ensures the unit timeline event_type check constraint accepts new values

alter table public.unit_timeline_events
  drop constraint if exists unit_timeline_events_event_type_check;

alter table public.unit_timeline_events
  add constraint unit_timeline_events_event_type_check check (
    event_type in (
      'unit_created',
      'status_change',
      'hold_assigned',
      'hold_released',
      'hold_expired',
      'sold',
      'price_updated',
      'details_updated',
      'assignment',
      'note',
      'release_requested',
      'release_approved',
      'release_rejected'
    )
  );



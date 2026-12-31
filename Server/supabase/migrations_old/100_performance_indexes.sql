-- Indexes for the lists that filter by organization or owner and sort by date.
-- The existing single-column indexes make Postgres either sort every matching
-- row or walk every organization's rows in date order.
--
-- Safe to re-run. Building an index briefly blocks writes to its table, so run
-- this at a quiet time.

CREATE INDEX IF NOT EXISTS idx_leads_org_created
  ON public.leads (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leads_assigned_created
  ON public.leads (assigned_to, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_org_created
  ON public.call_logs (organization_id, created_at DESC);

-- GET /api/tasks/user reads only the task rows of a much larger event table.
CREATE INDEX IF NOT EXISTS idx_timeline_tasks_org_created
  ON public.timeline_events (organization_id, created_at DESC)
  WHERE event_type = 'task';

CREATE INDEX IF NOT EXISTS idx_timeline_tasks_agent_created
  ON public.timeline_events (agent_id, created_at DESC)
  WHERE event_type = 'task';

CREATE INDEX IF NOT EXISTS idx_timeline_tasks_assigned_to
  ON public.timeline_events ((metadata ->> 'assigned_to'))
  WHERE event_type = 'task';

ANALYZE public.leads;
ANALYZE public.call_logs;
ANALYZE public.timeline_events;

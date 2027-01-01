-- 055_unit_release_requests.sql
-- CRM: table unit_release_requests

BEGIN;

CREATE TABLE IF NOT EXISTS public.unit_release_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  plot_id uuid NOT NULL,
  lead_id text NOT NULL,
  organization_id uuid NOT NULL,
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  status public.unit_release_request_status NOT NULL DEFAULT 'requested',
  reason text NOT NULL,
  new_lead_id text,
  decided_by uuid,
  decided_at timestamptz,
  decision_notes text,
  hold_status_snapshot text,
  hold_valid_till_snapshot timestamptz,
  hold_by_snapshot text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT unit_release_requests_pkey PRIMARY KEY (id),
  CONSTRAINT unit_release_requests_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE,
  CONSTRAINT unit_release_requests_new_lead_id_fkey FOREIGN KEY (new_lead_id) REFERENCES public.leads(id) ON DELETE SET NULL,
  CONSTRAINT unit_release_requests_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.users(id) ON DELETE SET NULL,
  CONSTRAINT unit_release_requests_plot_id_fkey FOREIGN KEY (plot_id) REFERENCES public.plots(id) ON DELETE CASCADE,
  CONSTRAINT unit_release_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT unit_release_requests_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS unit_release_requests_plot_idx ON public.unit_release_requests (plot_id);
CREATE INDEX IF NOT EXISTS unit_release_requests_lead_idx ON public.unit_release_requests (lead_id);
CREATE INDEX IF NOT EXISTS unit_release_requests_requested_by_idx ON public.unit_release_requests (requested_by);
CREATE INDEX IF NOT EXISTS unit_release_requests_status_idx ON public.unit_release_requests (status);
CREATE UNIQUE INDEX IF NOT EXISTS unit_release_requests_one_open_per_plot_idx ON public.unit_release_requests (plot_id)
  WHERE status = 'requested';

COMMIT;

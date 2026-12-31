-- 023_policy_acknowledgements.sql
-- Core: table policy_acknowledgements

BEGIN;

CREATE TABLE IF NOT EXISTS public.policy_acknowledgements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  policy_id text NOT NULL,
  user_id uuid NOT NULL,
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb DEFAULT '{}'::jsonb,
  CONSTRAINT policy_acknowledgements_pkey PRIMARY KEY (id),
  CONSTRAINT uq_policy_acknowledgement UNIQUE (policy_id, user_id),
  CONSTRAINT policy_acknowledgements_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE,
  CONSTRAINT policy_acknowledgements_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_policy_ack_org_user ON public.policy_acknowledgements (organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_policy_ack_policy ON public.policy_acknowledgements (policy_id);

ALTER TABLE public.policy_acknowledgements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow employees to insert their own acknowledgement" ON public.policy_acknowledgements;
CREATE POLICY "Allow employees to insert their own acknowledgement" ON public.policy_acknowledgements FOR INSERT
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Allow employees to view their own acknowledgements" ON public.policy_acknowledgements;
CREATE POLICY "Allow employees to view their own acknowledgements" ON public.policy_acknowledgements FOR SELECT
  USING ((user_id = auth.uid()) OR (organization_id IN ( SELECT users.organization_id FROM public.users WHERE ((users.id = auth.uid()) AND (users.role = ANY (ARRAY['administrator'::public.crm_role, 'organization'::public.crm_role, 'hr'::public.crm_role]))))));

COMMENT ON TABLE public.policy_acknowledgements IS 'Records digital signatures and policy acknowledgements per employee';

COMMIT;

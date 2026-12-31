-- 028_assignment_rule_agents.sql
-- CRM: table assignment_rule_agents

BEGIN;

CREATE TABLE IF NOT EXISTS public.assignment_rule_agents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  is_active boolean DEFAULT true,
  assignment_order integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assignment_rule_agents_pkey PRIMARY KEY (id),
  CONSTRAINT assignment_rule_agents_rule_id_agent_id_key UNIQUE (rule_id, agent_id),
  CONSTRAINT assignment_rule_agents_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT assignment_rule_agents_rule_id_fkey FOREIGN KEY (rule_id) REFERENCES public.assignment_rules(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_assignment_rule_agents_rule_id ON public.assignment_rule_agents (rule_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rule_agents_agent_id ON public.assignment_rule_agents (agent_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rule_agents_is_active ON public.assignment_rule_agents (is_active);

COMMIT;

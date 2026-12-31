-- 048_project_agents.sql
-- CRM: table project_agents

BEGIN;

CREATE TABLE IF NOT EXISTS public.project_agents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  agent_id uuid NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_agents_pkey PRIMARY KEY (id),
  CONSTRAINT project_agents_project_id_agent_id_key UNIQUE (project_id, agent_id),
  CONSTRAINT project_agents_agent_id_fkey FOREIGN KEY (agent_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT project_agents_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_agents_project_id ON public.project_agents (project_id);
CREATE INDEX IF NOT EXISTS idx_project_agents_agent_id ON public.project_agents (agent_id);
CREATE INDEX IF NOT EXISTS idx_project_agents_is_active ON public.project_agents (is_active);
CREATE INDEX IF NOT EXISTS idx_project_agents_project_agent_active ON public.project_agents (project_id, agent_id, is_active);

COMMIT;

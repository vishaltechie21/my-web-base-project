-- Migration: Create Project Agents Assignment Table
-- This migration creates a many-to-many relationship table between projects and agents
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1. Create project_agents table (Many-to-Many relationship)
CREATE TABLE IF NOT EXISTS public.project_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  UNIQUE(project_id, agent_id)
);

-- 2. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_project_agents_project_id ON public.project_agents(project_id);
CREATE INDEX IF NOT EXISTS idx_project_agents_agent_id ON public.project_agents(agent_id);
CREATE INDEX IF NOT EXISTS idx_project_agents_is_active ON public.project_agents(is_active);
CREATE INDEX IF NOT EXISTS idx_project_agents_project_agent_active ON public.project_agents(project_id, agent_id, is_active);

-- 3. Add helpful comments for documentation
COMMENT ON TABLE public.project_agents IS 'Many-to-many relationship between projects and agents. Agents can only see and select projects assigned to them in deal stages.';
COMMENT ON COLUMN public.project_agents.project_id IS 'Reference to the project';
COMMENT ON COLUMN public.project_agents.agent_id IS 'Reference to the agent (user with role agent)';
COMMENT ON COLUMN public.project_agents.is_active IS 'Whether this agent assignment is currently active';
COMMENT ON COLUMN public.project_agents.updated_at IS 'Last update timestamp, maintained by application layer';


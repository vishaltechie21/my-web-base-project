-- Migration: Create Assignment Rules Tables
-- This migration creates tables for assignment rules system with default rules support

-- 1. Assignment Rules Table
CREATE TABLE public.assignment_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rule_name text NOT NULL,
  description text,
  is_active boolean DEFAULT true,
  is_default boolean DEFAULT false, -- Marks system-created default rules
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  
  UNIQUE(organization_id, rule_name)
);

-- 2. Rule Agents Table (Many-to-Many relationship)
CREATE TABLE public.assignment_rule_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL REFERENCES public.assignment_rules(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_active boolean DEFAULT true,
  assignment_order integer DEFAULT 0, -- For round-robin tracking
  created_at timestamptz NOT NULL DEFAULT now(),
  
  UNIQUE(rule_id, agent_id)
);

-- 3. Add rule_id to ad_accounts table (links campaigns to rules)
ALTER TABLE public.ad_accounts 
ADD COLUMN rule_id uuid REFERENCES public.assignment_rules(id) ON DELETE SET NULL;

-- 4. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_assignment_rules_organization_id ON public.assignment_rules(organization_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_is_active ON public.assignment_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_assignment_rules_is_default ON public.assignment_rules(is_default);
CREATE INDEX IF NOT EXISTS idx_assignment_rule_agents_rule_id ON public.assignment_rule_agents(rule_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rule_agents_agent_id ON public.assignment_rule_agents(agent_id);
CREATE INDEX IF NOT EXISTS idx_assignment_rule_agents_is_active ON public.assignment_rule_agents(is_active);
CREATE INDEX IF NOT EXISTS idx_ad_accounts_rule_id ON public.ad_accounts(rule_id);

-- 5. Add comments for documentation
COMMENT ON TABLE public.assignment_rules IS 'Assignment rules for automatic lead distribution';
COMMENT ON COLUMN public.assignment_rules.is_default IS 'True for system-created default rules, false for custom rules';
COMMENT ON COLUMN public.assignment_rule_agents.assignment_order IS 'Order tracking for round-robin assignment';
COMMENT ON COLUMN public.ad_accounts.rule_id IS 'Assignment rule linked to this ad account/campaign';

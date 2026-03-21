-- Create whatsapp_workflows table
CREATE TABLE IF NOT EXISTS public.whatsapp_workflows (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    trigger_type text NOT NULL CHECK (trigger_type IN ('new_lead', 'direct_message', 'scheduler')),
    is_active boolean DEFAULT true,
    metadata jsonb DEFAULT '{}'::jsonb, -- Store scheduler config (cron/time) or filter criteria here
    created_at timestamptz DEFAULT NOW(),
    updated_at timestamptz DEFAULT NOW()
);

-- Create whatsapp_workflow_steps table
CREATE TABLE IF NOT EXISTS public.whatsapp_workflow_steps (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id uuid REFERENCES public.whatsapp_workflows(id) ON DELETE CASCADE,
    template_name text NOT NULL, -- Storing name/ID of the approved template
    step_order integer NOT NULL, -- Defines the sequence (1, 2, 3...)
    delay_minutes integer DEFAULT 0, -- Delay before sending this step
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz DEFAULT NOW(),
    updated_at timestamptz DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_whatsapp_workflows_org_id ON public.whatsapp_workflows(organization_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_workflow_steps_workflow_id ON public.whatsapp_workflow_steps(workflow_id);

-- Add comments
COMMENT ON TABLE public.whatsapp_workflows IS 'Stores WhatsApp automation workflows';
COMMENT ON COLUMN public.whatsapp_workflows.trigger_type IS 'Type of trigger: new_lead, direct_message, or scheduler';
COMMENT ON TABLE public.whatsapp_workflow_steps IS 'Stores steps for each workflow (template sequence)';
COMMENT ON COLUMN public.whatsapp_workflow_steps.step_order IS 'The order of execution for this step in the workflow';

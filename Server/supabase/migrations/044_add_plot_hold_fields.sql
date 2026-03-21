-- Migration: Add plot_id to leads and hold_by to plots for deal-inventory integration
-- This migration enables connecting deals to inventory units and tracking who holds units during negotiation
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer

-- 1) Add plot_id column to leads table (nullable for backward compatibility)
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS plot_id uuid REFERENCES public.plots(id) ON DELETE SET NULL;

-- 2) Add hold_by column to plots table (nullable text for user name)
ALTER TABLE public.plots
ADD COLUMN IF NOT EXISTS hold_by text;

-- 3) Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_leads_plot_id ON public.leads(plot_id);
CREATE INDEX IF NOT EXISTS idx_plots_hold_by ON public.plots(hold_by) WHERE hold_by IS NOT NULL;

-- 4) Add helpful comments for documentation
COMMENT ON COLUMN public.leads.plot_id IS 'Reference to the inventory unit (plot/flat/shop) associated with this deal/lead. When deal is closed won, this unit will be automatically marked as sold.';
COMMENT ON COLUMN public.plots.hold_by IS 'Name of the user/agent who is holding this unit during negotiation stage. Used to prevent other users from selecting already held units.';


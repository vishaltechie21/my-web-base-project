-- Add deal management fields to leads table
-- This migration adds fields to support converting leads to deals and tracking deal stages

-- Add deal-related columns to leads table
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS is_deal boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS deal_stage text CHECK (deal_stage IN ('Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost')),
ADD COLUMN IF NOT EXISTS deal_value numeric(15, 2),
ADD COLUMN IF NOT EXISTS deal_start_date date,
ADD COLUMN IF NOT EXISTS deal_loss_reason text,
ADD COLUMN IF NOT EXISTS deal_end_date date;


-- Create index for is_deal for better query performance
CREATE INDEX IF NOT EXISTS idx_leads_is_deal ON public.leads(is_deal);

-- Create index for deal_stage
CREATE INDEX IF NOT EXISTS idx_leads_deal_stage ON public.leads(deal_stage) WHERE deal_stage IS NOT NULL;

-- Add comment to explain the fields
COMMENT ON COLUMN public.leads.is_deal IS 'Marks whether a lead has been converted to a deal';
COMMENT ON COLUMN public.leads.deal_stage IS 'Current stage of the deal: Qualified, Site Visit, Quotation, Negotiation, Closed Won, Closed Lost';
COMMENT ON COLUMN public.leads.deal_value IS 'Estimated or final value of the deal';
COMMENT ON COLUMN public.leads.deal_start_date IS 'Date when the lead was converted to a deal';
COMMENT ON COLUMN public.leads.deal_loss_reason IS 'Reason for losing the deal when deal_stage is Closed Lost';
COMMENT ON COLUMN public.leads.deal_end_date IS 'Date when the deal was closed (won or lost)';
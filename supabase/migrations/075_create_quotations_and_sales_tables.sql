-- Migration: Create Quotations and Sales Tables with Per-Unit Pricing
-- This migration creates tables for managing quotations and sales with per-unit pricing support
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at and totals will be maintained by application layer

-- 1) Create quotations table
CREATE TABLE IF NOT EXISTS public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  
  -- Quotation details
  quotation_number text UNIQUE,
  quotation_date date NOT NULL DEFAULT CURRENT_DATE,
  expiry_date date,
  total_amount numeric(15, 2) NOT NULL CHECK (total_amount >= 0),
  
  -- Metadata
  notes text,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- 2) Create quotation_items table for per-unit pricing
CREATE TABLE IF NOT EXISTS public.quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  plot_id uuid NOT NULL REFERENCES public.plots(id) ON DELETE RESTRICT,
  
  -- Pricing details
  unit_price numeric(15, 2) NOT NULL CHECK (unit_price > 0),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  discount_amount numeric(15, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  line_total numeric(15, 2) NOT NULL CHECK (line_total > 0),
  
  -- Ordering
  item_order integer NOT NULL DEFAULT 1,
  
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  
  -- Ensure unique plot per quotation
  UNIQUE(quotation_id, plot_id)
);

-- 3) Create sales table (one per Closed Won deal)
CREATE TABLE IF NOT EXISTS public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  quotation_id uuid REFERENCES public.quotations(id) ON DELETE SET NULL,
  
  -- Sale details
  sale_date date NOT NULL DEFAULT CURRENT_DATE,
  total_amount numeric(15, 2) NOT NULL CHECK (total_amount >= 0),
  
  -- Sale information
  sold_to text,
  sold_by text,
  
  -- Metadata
  notes text,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- 4) Create sale_items table for per-unit sold amounts
CREATE TABLE IF NOT EXISTS public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  plot_id uuid NOT NULL REFERENCES public.plots(id) ON DELETE RESTRICT,
  
  -- Sold amount for this specific unit
  sold_price numeric(15, 2) NOT NULL CHECK (sold_price > 0),
  
  -- Ordering
  item_order integer NOT NULL DEFAULT 1,
  
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  
  -- Ensure unique plot per sale
  UNIQUE(sale_id, plot_id)
);

-- 5) Create indexes for quotations
CREATE INDEX IF NOT EXISTS idx_quotations_lead_id ON public.quotations(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotations_project_id ON public.quotations(project_id);
CREATE INDEX IF NOT EXISTS idx_quotations_date ON public.quotations(quotation_date DESC);
CREATE INDEX IF NOT EXISTS idx_quotations_number ON public.quotations(quotation_number) WHERE quotation_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_quotations_created_by ON public.quotations(created_by);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation_id ON public.quotation_items(quotation_id);
CREATE INDEX IF NOT EXISTS idx_quotation_items_plot_id ON public.quotation_items(plot_id);

-- 6) Create indexes for sales
CREATE INDEX IF NOT EXISTS idx_sales_lead_id ON public.sales(lead_id);
CREATE INDEX IF NOT EXISTS idx_sales_quotation_id ON public.sales(quotation_id) WHERE quotation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sales_date ON public.sales(sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_created_by ON public.sales(created_by);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_plot_id ON public.sale_items(plot_id);

-- 7) Add helpful comments for documentation
COMMENT ON TABLE public.quotations IS 'Quotations created for leads with support for multiple quotations per lead and per-unit pricing';
COMMENT ON COLUMN public.quotations.lead_id IS 'Reference to the lead this quotation belongs to';
COMMENT ON COLUMN public.quotations.project_id IS 'Reference to the project this quotation is for';
COMMENT ON COLUMN public.quotations.quotation_number IS 'Unique quotation number (e.g., QTN-20241201-001). Generated by application layer';
COMMENT ON COLUMN public.quotations.quotation_date IS 'Date when quotation was created';
COMMENT ON COLUMN public.quotations.expiry_date IS 'Optional expiry date for the quotation';
COMMENT ON COLUMN public.quotations.total_amount IS 'Total amount of the quotation (sum of all line items). This equals the deal_value on leads table. Maintained by application layer';
COMMENT ON COLUMN public.quotations.notes IS 'Additional notes or remarks about the quotation';
COMMENT ON COLUMN public.quotations.created_by IS 'User who created this quotation';

COMMENT ON TABLE public.quotation_items IS 'Individual line items in a quotation, supporting per-unit pricing with discount capability';
COMMENT ON COLUMN public.quotation_items.quotation_id IS 'Reference to the parent quotation';
COMMENT ON COLUMN public.quotation_items.plot_id IS 'Reference to the plot/unit being quoted';
COMMENT ON COLUMN public.quotation_items.unit_price IS 'Price per unit';
COMMENT ON COLUMN public.quotation_items.quantity IS 'Quantity (typically 1 for real estate units)';
COMMENT ON COLUMN public.quotation_items.discount_amount IS 'Discount amount applied to this line item';
COMMENT ON COLUMN public.quotation_items.line_total IS 'Calculated total: (unit_price * quantity) - discount_amount. Maintained by application layer';
COMMENT ON COLUMN public.quotation_items.item_order IS 'Display order of items in the quotation';

COMMENT ON TABLE public.sales IS 'Sales records for Closed Won deals with per-unit pricing support';
COMMENT ON COLUMN public.sales.lead_id IS 'Reference to the lead that was closed as won';
COMMENT ON COLUMN public.sales.quotation_id IS 'Optional reference to the quotation that led to this sale';
COMMENT ON COLUMN public.sales.sale_date IS 'Date when the sale was completed';
COMMENT ON COLUMN public.sales.total_amount IS 'Total sale amount (sum of all sale items). This equals the deal_value on leads table when deal is closed as won. Maintained by application layer';
COMMENT ON COLUMN public.sales.sold_to IS 'Name of the buyer';
COMMENT ON COLUMN public.sales.sold_by IS 'Name of the salesperson who closed the deal';
COMMENT ON COLUMN public.sales.notes IS 'Additional notes about the sale';
COMMENT ON COLUMN public.sales.created_by IS 'User who created this sale record';

COMMENT ON TABLE public.sale_items IS 'Individual units sold in a sale with per-unit sold prices';
COMMENT ON COLUMN public.sale_items.sale_id IS 'Reference to the parent sale';
COMMENT ON COLUMN public.sale_items.plot_id IS 'Reference to the plot/unit that was sold';
COMMENT ON COLUMN public.sale_items.sold_price IS 'Actual price at which this specific unit was sold. This value updates plots.price when sale is created';
COMMENT ON COLUMN public.sale_items.item_order IS 'Display order of items in the sale';


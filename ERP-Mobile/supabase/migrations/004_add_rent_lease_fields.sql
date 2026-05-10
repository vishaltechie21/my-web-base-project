-- Migration to add fields for Rent and Lease properties
ALTER TABLE public.properties 
ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(15, 2),
ADD COLUMN IF NOT EXISTS maintenance_charges NUMERIC(15, 2),
ADD COLUMN IF NOT EXISTS maintenance_period VARCHAR(20), -- Monthly, Quarterly
ADD COLUMN IF NOT EXISTS agreement_duration VARCHAR(50),
ADD COLUMN IF NOT EXISTS notice_period VARCHAR(50),
ADD COLUMN IF NOT EXISTS is_negotiable BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS preferred_tenants TEXT[], -- Family, Bachelors, Company, Any
ADD COLUMN IF NOT EXISTS lease_amount NUMERIC(15, 2),
ADD COLUMN IF NOT EXISTS lease_payment_period VARCHAR(50),
ADD COLUMN IF NOT EXISTS lease_duration_years NUMERIC(5, 2),
ADD COLUMN IF NOT EXISTS lock_in_period_months INTEGER,
ADD COLUMN IF NOT EXISTS incremental_terms_percent NUMERIC(5, 2),
ADD COLUMN IF NOT EXISTS possession_date DATE,
ADD COLUMN IF NOT EXISTS maintenance_responsibility VARCHAR(50); -- Owner, Tenant

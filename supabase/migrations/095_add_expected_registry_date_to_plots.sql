-- Add expected_registry_date column to the plots table
ALTER TABLE plots 
ADD COLUMN expected_registry_date TIMESTAMP WITH TIME ZONE;

-- Add expected_registry_date column to the sales table
ALTER TABLE sales
ADD COLUMN expected_registry_date TIMESTAMP WITH TIME ZONE;

-- Add comments
COMMENT ON COLUMN plots.expected_registry_date IS 'The expected date for the unit registry, typically set when status is sold.';
COMMENT ON COLUMN sales.expected_registry_date IS 'The expected date for the unit registry, captured at the time of sale.';

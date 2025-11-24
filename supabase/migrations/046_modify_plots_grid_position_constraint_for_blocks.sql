-- Migration: Modify plots grid position constraint to support blocks
-- This migration modifies the grid position uniqueness constraint to allow different blocks
-- to have plots at the same grid position (e.g., Block A and Block B can both have Row 1, Col 1)
-- Following cursor rules: triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false
-- Updated_at will be maintained by application layer
--
-- SAFETY: This migration is backwards-compatible:
-- - It only replaces a global constraint with a partial one (no data loss)
-- - Existing plots without blocks continue to have unique positions
-- - Plots with blocks can now share grid positions across different blocks
-- - Uses conditional execution (IF EXISTS) to prevent errors on re-runs

-- Step 1: Create the new partial unique index FIRST (before dropping old constraint)
-- This ensures no gap in data integrity protection
-- This index only applies to plots without blocks (block_id IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_project_grid_position_no_block 
ON public.plots(project_id, grid_row, grid_col) 
WHERE block_id IS NULL;

-- Step 2: Drop the old global unique constraint that prevents blocks from sharing grid positions
-- The old constraint was: UNIQUE (project_id, grid_row, grid_col) from migration 042
-- We safely drop it only after the new partial index is in place
DO $$ 
DECLARE
  constraint_name text;
BEGIN
  -- Find the constraint name dynamically to avoid hardcoding
  -- This finds the unique constraint on (project_id, grid_row, grid_col) that doesn't include block_id
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'public.plots'::regclass
    AND contype = 'u'
    AND array_length(conkey, 1) = 3
    AND EXISTS (
      SELECT 1 FROM unnest(conkey) AS col_idx
      JOIN pg_attribute ON pg_attribute.attrelid = conrelid AND pg_attribute.attnum = col_idx
      WHERE pg_attribute.attname = 'project_id'
    )
    AND EXISTS (
      SELECT 1 FROM unnest(conkey) AS col_idx
      JOIN pg_attribute ON pg_attribute.attrelid = conrelid AND pg_attribute.attnum = col_idx
      WHERE pg_attribute.attname = 'grid_row'
    )
    AND EXISTS (
      SELECT 1 FROM unnest(conkey) AS col_idx
      JOIN pg_attribute ON pg_attribute.attrelid = conrelid AND pg_attribute.attnum = col_idx
      WHERE pg_attribute.attname = 'grid_col'
    )
    AND NOT EXISTS (
      SELECT 1 FROM unnest(conkey) AS col_idx
      JOIN pg_attribute ON pg_attribute.attrelid = conrelid AND pg_attribute.attnum = col_idx
      WHERE pg_attribute.attname = 'block_id'
    )
  LIMIT 1;

  -- Drop the constraint if found (using IF EXISTS for safety)
  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.plots DROP CONSTRAINT IF EXISTS ' || quote_ident(constraint_name);
    RAISE NOTICE 'Dropped old constraint: %', constraint_name;
  ELSE
    RAISE NOTICE 'Old constraint not found - may have been dropped already or never existed';
  END IF;
END $$;

-- Step 3: Verify the partial unique index for blocks exists (should be from migration 043)
-- This ensures plots with blocks have unique positions within each block
-- The index idx_plots_block_grid_position handles block-specific uniqueness
-- If it doesn't exist, this will be a no-op due to IF NOT EXISTS
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_block_grid_position 
ON public.plots(block_id, grid_row, grid_col) 
WHERE block_id IS NOT NULL;

-- Step 4: Add helpful comments for documentation
COMMENT ON INDEX idx_plots_project_grid_position_no_block IS 
  'Ensures unique grid positions for plots without blocks (block_id IS NULL). This partial index maintains backward compatibility for projects without blocks. Plots with blocks (block_id IS NOT NULL) use idx_plots_block_grid_position instead, allowing different blocks to have plots at the same grid position.';

COMMENT ON INDEX idx_plots_block_grid_position IS 
  'Ensures unique grid positions within each block (block_id IS NOT NULL). This allows different blocks to have plots at the same grid position (e.g., Block A Row 1 Col 1 and Block B Row 1 Col 1 are both valid).';


-- Add assignment_rule column to meta_forms table
-- This allows linking Meta forms to assignment rules for automatic lead assignment
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

begin;

-- ============================================================================
-- PART 1: Add assignment_rule column to meta_forms table
-- ============================================================================

-- Add assignment_rule column (nullable UUID to reference assignment_rules table)
ALTER TABLE meta_forms
ADD COLUMN IF NOT EXISTS assignment_rule uuid;

-- ============================================================================
-- PART 2: Add foreign key constraint to assignment_rules table
-- ============================================================================

-- Add foreign key constraint to assignment_rules table (only if it doesn't exist)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'meta_forms_assignment_rule_fkey'
  ) THEN
    ALTER TABLE meta_forms 
    ADD CONSTRAINT meta_forms_assignment_rule_fkey 
    FOREIGN KEY (assignment_rule) 
    REFERENCES assignment_rules(id) 
    ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================================
-- PART 3: Add index for performance
-- ============================================================================

-- Create index for better query performance when looking up forms by assignment rule
CREATE INDEX IF NOT EXISTS idx_meta_forms_assignment_rule 
ON meta_forms(assignment_rule);

-- ============================================================================
-- PART 4: Add helpful comments
-- ============================================================================

COMMENT ON COLUMN meta_forms.assignment_rule IS 
  'Reference to assignment_rules table. When set, leads from this form will be automatically assigned using the specified rule.';

commit;


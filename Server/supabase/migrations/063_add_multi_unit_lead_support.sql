-- Adds support for tracking multiple units per lead across negotiation and closing.
-- 1) Add new columns for primary plot reference (backwards compatible) and an array of plot ids.
ALTER TABLE leads
ADD COLUMN IF NOT EXISTS primary_plot_id uuid,
ADD COLUMN IF NOT EXISTS plot_ids uuid[];

-- 2) Backfill newly added columns from the legacy plot_id reference.
UPDATE leads
SET primary_plot_id = plot_id
WHERE primary_plot_id IS NULL
  AND plot_id IS NOT NULL;

UPDATE leads
SET plot_ids = ARRAY[plot_id]
WHERE plot_id IS NOT NULL
  AND (plot_ids IS NULL OR array_length(plot_ids, 1) = 0);

-- Ensure array column is never null for simpler queries.
UPDATE leads
SET plot_ids = '{}'::uuid[]
WHERE plot_ids IS NULL;

ALTER TABLE leads
ALTER COLUMN plot_ids SET DEFAULT '{}'::uuid[];

ALTER TABLE leads
ALTER COLUMN plot_ids SET NOT NULL;

-- 3) Add a FK constraint for the optional primary plot reference.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'leads_primary_plot_id_fkey'
      AND table_name = 'leads'
  ) THEN
    ALTER TABLE ONLY leads
    ADD CONSTRAINT leads_primary_plot_id_fkey
    FOREIGN KEY (primary_plot_id)
    REFERENCES plots (id)
    ON DELETE SET NULL;
  END IF;
END $$;

-- 4) Helpful indexes for lookups.
CREATE INDEX IF NOT EXISTS leads_primary_plot_id_idx ON leads (primary_plot_id);
CREATE INDEX IF NOT EXISTS leads_plot_ids_gin_idx ON leads USING gin (plot_ids);


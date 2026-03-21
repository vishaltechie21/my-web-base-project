-- 1) Remove the old "Project-wide" uniqueness rule
ALTER TABLE public.plots DROP CONSTRAINT IF EXISTS plots_project_id_plot_number_key;

-- 2) Create the new "Per-Block" uniqueness rule
-- This allows '1' in Block A and '1' in Block B,
-- but STOPS you from adding a second '1' in Block A.
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_block_plot_number 
ON public.plots(block_id, plot_number) 
WHERE block_id IS NOT NULL;

-- 3) Safety rule for units not in any block
CREATE UNIQUE INDEX IF NOT EXISTS idx_plots_project_plot_number_no_block 
ON public.plots(project_id, plot_number) 
WHERE block_id IS NULL;

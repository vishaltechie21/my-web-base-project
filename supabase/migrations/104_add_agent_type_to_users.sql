ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS agent_type text DEFAULT 'human';

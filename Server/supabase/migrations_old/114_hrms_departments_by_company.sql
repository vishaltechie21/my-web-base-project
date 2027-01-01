-- 114: departments belong to one company, the peer ratings table, and absences without a check-in. Safe to run more than once.
-- Run this BEFORE starting the server version that comes with it. Nothing is deleted.

-- 1. DEPARTMENTS. Older databases have this table without a company; new ones do not have it at all.
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NULL,
  department_type text NOT NULL DEFAULT 'non_calling',
  role_category text NULL,
  capacity integer NULL DEFAULT 0,
  current_strength integer NULL DEFAULT 0,
  is_active boolean NULL DEFAULT true,
  created_at timestamptz NULL DEFAULT now(),
  updated_at timestamptz NULL DEFAULT now()
);
ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS organization_id uuid NULL REFERENCES public.users(id) ON DELETE CASCADE;

-- Two companies may both have a "Sales": a rule that allows each name only once must go.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.conname FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'name'
    WHERE c.conrelid = 'public.departments'::regclass AND c.contype = 'u' AND c.conkey = ARRAY[a.attnum] LOOP
    EXECUTE format('ALTER TABLE public.departments DROP CONSTRAINT %I', r.conname);
  END LOOP;
  FOR r IN SELECT i.indexrelid::regclass AS idx FROM pg_index i
    WHERE i.indrelid = 'public.departments'::regclass AND i.indisunique AND NOT i.indisprimary
      AND pg_get_indexdef(i.indexrelid) !~ 'organization_id' AND pg_get_indexdef(i.indexrelid) ~ '\((name|lower\(\(?name\)?(::text)?\))[^,]*\)' LOOP
    EXECUTE format('DROP INDEX %s', r.idx);
  END LOOP;
END $$;

-- Give each old department to the company whose people are in it. If several companies used the
-- same one, each gets its own. If nobody used it and there is only one company, it is theirs.
-- What is left has no company: it stays in the table but is not shown to anyone but the administrator.
DO $$
DECLARE u record; v_dept uuid; v_only uuid; v_left integer;
BEGIN
  FOR u IN
    SELECT o.id AS org, lower(btrim(p.department)) AS name, count(*) AS people
    FROM (SELECT CASE WHEN role::text = 'organization' THEN id ELSE organization_id END AS org_id, department FROM public.users) p
    JOIN public.users o ON o.id = p.org_id
    WHERE btrim(p.department) <> '' AND EXISTS (SELECT 1 FROM public.departments d WHERE d.organization_id IS NULL AND lower(btrim(d.name)) = lower(btrim(p.department)))
      AND NOT EXISTS (SELECT 1 FROM public.departments d WHERE d.organization_id = o.id AND lower(btrim(d.name)) = lower(btrim(p.department)))
    GROUP BY 1, 2 ORDER BY 2, 3 DESC, 1
  LOOP
    SELECT id INTO v_dept FROM public.departments WHERE organization_id IS NULL AND lower(btrim(name)) = u.name ORDER BY created_at, id LIMIT 1;
    IF v_dept IS NOT NULL THEN
      UPDATE public.departments SET organization_id = u.org WHERE id = v_dept;
    ELSE
      INSERT INTO public.departments (organization_id, name, description, department_type, role_category, capacity, is_active)
      SELECT u.org, name, description, department_type, role_category, capacity, is_active
      FROM public.departments WHERE lower(btrim(name)) = u.name ORDER BY created_at, id LIMIT 1;
    END IF;
  END LOOP;

  SELECT (array_agg(id))[1] INTO v_only FROM public.users WHERE role::text = 'organization' HAVING count(*) = 1;
  IF v_only IS NOT NULL THEN
    UPDATE public.departments d SET organization_id = v_only
    WHERE d.id IN (SELECT DISTINCT ON (lower(btrim(name))) id FROM public.departments WHERE organization_id IS NULL ORDER BY lower(btrim(name)), created_at, id)
      AND NOT EXISTS (SELECT 1 FROM public.departments x WHERE x.organization_id = v_only AND lower(btrim(x.name)) = lower(btrim(d.name)));
  END IF;

  SELECT count(*) INTO v_left FROM public.departments WHERE organization_id IS NULL;
  IF v_left > 0 THEN RAISE NOTICE '% old departments have no company. See them with: SELECT * FROM departments WHERE organization_id IS NULL', v_left; END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_departments_company_name ON public.departments (organization_id, lower(btrim(name)));

-- 2. PEER RATINGS: read by the appraisal score, one rating per colleague and period.
CREATE TABLE IF NOT EXISTS public.peer_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rating numeric(2,1) NOT NULL CHECK (rating BETWEEN 0 AND 5),
  comments text NULL,
  period text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, rater_id, period)
);

-- 3. ATTENDANCE: somebody who is absent has no check-in time. Live databases allow this already.
ALTER TABLE IF EXISTS public.attendance ALTER COLUMN check_in_time DROP NOT NULL;

-- 4. Only the server reads and writes these two tables.
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peer_ratings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.departments, public.peer_ratings FROM anon, authenticated;
GRANT ALL ON public.departments, public.peer_ratings TO service_role;

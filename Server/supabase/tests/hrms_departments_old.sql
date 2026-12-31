-- A database from before migration 114: departments without a company, each name only once.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS department text;
CREATE TABLE public.departments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, description text,
  department_type text NOT NULL DEFAULT 'non_calling', role_category text, capacity integer DEFAULT 0, current_strength integer DEFAULT 0,
  is_active boolean DEFAULT true, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
INSERT INTO users (id, name, role) VALUES ('d0000000-0000-4000-8000-00000000000a', 'Dept A', 'organization'), ('d0000000-0000-4000-8000-00000000000b', 'Dept B', 'organization');
INSERT INTO users (name, organization_id, department) VALUES
  ('a1', 'd0000000-0000-4000-8000-00000000000a', 'Sales'), ('a2', 'd0000000-0000-4000-8000-00000000000a', 'Sales'),
  ('a3', 'd0000000-0000-4000-8000-00000000000a', 'Store'), ('b1', 'd0000000-0000-4000-8000-00000000000b', 'sales ');
INSERT INTO departments (name, description, capacity) VALUES ('Sales', 'Orders', 8), ('Store', NULL, 3), ('Nobody', NULL, 1);

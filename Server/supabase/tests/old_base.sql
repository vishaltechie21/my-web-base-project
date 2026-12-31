-- The few older tables that migrations_old/090 to 114 build on.
CREATE TABLE public.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, organization_id uuid REFERENCES public.users(id),
  role text NOT NULL DEFAULT 'other', status text NOT NULL DEFAULT 'active');
CREATE TABLE public.leave_types (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, is_paid boolean, is_short_leave boolean);
CREATE FUNCTION public.fn_touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

DO $$
BEGIN
  ALTER TYPE public.profile_type ADD VALUE 'trainer';
EXCEPTION
  WHEN duplicate_object THEN
    RAISE NOTICE 'trainer already exists in profile_type enum';
END $$;

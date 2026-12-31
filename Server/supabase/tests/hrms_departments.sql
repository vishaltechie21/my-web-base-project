-- What migration 114 must have done to that database, also when it ran twice.
DO $$
DECLARE a uuid := 'd0000000-0000-4000-8000-00000000000a'; b uuid := 'd0000000-0000-4000-8000-00000000000b';
BEGIN
  ASSERT (SELECT string_agg(name, ',' ORDER BY name) FROM departments WHERE organization_id = a) = 'Sales,Store', 'company A departments';
  ASSERT (SELECT string_agg(name || capacity || description, ',') FROM departments WHERE organization_id = b) = 'Sales8Orders', 'company B departments';
  RAISE NOTICE 'ok  each company gets its own departments';
  ASSERT (SELECT string_agg(name, ',') FROM departments WHERE organization_id IS NULL) = 'Nobody', 'unused department kept';
  RAISE NOTICE 'ok  an unused department is kept, not deleted';
  BEGIN
    INSERT INTO departments (organization_id, name) VALUES (a, ' SALES');
    ASSERT false, 'same name twice in one company';
  EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok  one name only once in a company'; END;
  ASSERT NOT has_table_privilege('anon', 'departments', 'SELECT') AND NOT has_table_privilege('authenticated', 'departments', 'UPDATE')
    AND has_table_privilege('service_role', 'departments', 'INSERT') AND NOT has_table_privilege('anon', 'peer_ratings', 'SELECT'), 'table rights';
  RAISE NOTICE 'ok  only the server reads departments and peer ratings';
END $$;

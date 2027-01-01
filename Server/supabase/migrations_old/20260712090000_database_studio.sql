-- Create database studio helper RPC and audit log table
CREATE OR REPLACE FUNCTION public.exec_sql(query_text text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    result json;
    rows_affected integer;
BEGIN
    -- Enforce local statement timeout of 30 seconds (30000ms)
    PERFORM set_config('statement_timeout', '30000', true);

    IF UPPER(TRIM(query_text)) LIKE 'SELECT%' OR UPPER(TRIM(query_text)) LIKE 'WITH%' THEN
        EXECUTE 'SELECT json_agg(t) FROM (' || query_text || ') t' INTO result;
        RETURN json_build_object('success', true, 'data', COALESCE(result, '[]'::json));
    ELSE
        EXECUTE query_text;
        GET DIAGNOSTICS rows_affected = ROW_COUNT;
        RETURN json_build_object('success', true, 'rows_affected', rows_affected);
    END IF;
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Create audit logs table
CREATE TABLE IF NOT EXISTS public.database_studio_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    user_email TEXT NOT NULL,
    operation_type TEXT NOT NULL,
    executed_sql TEXT NOT NULL,
    client_ip TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable RLS and restrict direct client access to audit logs (read-only for service-role bypass)
ALTER TABLE public.database_studio_audit_logs ENABLE ROW LEVEL SECURITY;

-- Grant permissions for meta_webhook_config table
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

-- Grant all permissions to authenticated users
GRANT ALL ON meta_webhook_config TO authenticated;
GRANT ALL ON meta_webhook_config TO service_role;

-- Grant usage on the sequence (for auto-generated IDs)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Add helpful comment
COMMENT ON TABLE meta_webhook_config IS 'Meta Ads webhook configuration per organization - permissions granted to authenticated users';

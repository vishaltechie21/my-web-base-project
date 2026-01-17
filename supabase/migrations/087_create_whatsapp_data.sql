-- Create whatsapp_data table to store WhatsApp communication status and templates
-- Following cursor rules: rls: false, triggers_allowed: false, rpc_allowed: false, db_functions_allowed: false

CREATE TABLE IF NOT EXISTS public.whatsapp_data (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
    phone_number text NOT NULL,
    is_chat_added boolean DEFAULT false,
    approved_template_name text,
    template_status text, -- e.g., 'APPROVED', 'PENDING', 'REJECTED'
    last_message_sent_at timestamptz,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz DEFAULT NOW(),
    updated_at timestamptz DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_whatsapp_data_org_id ON public.whatsapp_data(organization_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_data_phone ON public.whatsapp_data(phone_number);

-- Add helpful comments
COMMENT ON TABLE public.whatsapp_data IS 'Table to store WhatsApp data including phone numbers, chat status, and approved templates';
COMMENT ON COLUMN public.whatsapp_data.phone_number IS 'The WhatsApp phone number';
COMMENT ON COLUMN public.whatsapp_data.is_chat_added IS 'Whether a chat has been initiated/added for this number';
COMMENT ON COLUMN public.whatsapp_data.approved_template_name IS 'The name of the WhatsApp template approved for this number/use-case';
COMMENT ON COLUMN public.whatsapp_data.template_status IS 'Status of the template (e.g., APPROVED, PENDING)';

-- Removed trigger, will be handled via application code


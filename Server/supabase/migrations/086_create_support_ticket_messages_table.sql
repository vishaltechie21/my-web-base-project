-- Create support_ticket_messages table
CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  attachments JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  is_internal BOOLEAN DEFAULT FALSE
);

-- Indexes for support_ticket_messages
CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_id ON support_ticket_messages(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_user_id ON support_ticket_messages(user_id);

-- Comments for documentation
COMMENT ON TABLE support_ticket_messages IS 'Messages/conversation within support tickets';
COMMENT ON COLUMN support_ticket_messages.ticket_id IS 'Reference to the parent support ticket';
COMMENT ON COLUMN support_ticket_messages.user_id IS 'User who sent the message';
COMMENT ON COLUMN support_ticket_messages.message IS 'Message content';
COMMENT ON COLUMN support_ticket_messages.is_internal IS 'Internal notes visible only to assignee (not implemented in UI yet)';

-- Create ticket_status enum
-- Note: If this fails with "type already exists", that's OK - skip to next statement
CREATE TYPE ticket_status AS ENUM (
  'pending',
  'read',
  'in_progress',
  'resolved',
  'closed',
  'cancelled'
);

-- Create ticket_priority enum
-- Note: If this fails with "type already exists", that's OK - skip to next statement
CREATE TYPE ticket_priority AS ENUM (
  'low',
  'medium',
  'high',
  'urgent'
);

-- Create support_tickets table
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number VARCHAR(50) UNIQUE NOT NULL,
  subject VARCHAR(255) NOT NULL,
  description TEXT,
  status ticket_status DEFAULT 'pending',
  priority ticket_priority DEFAULT 'medium',
  
  -- User relationships
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_to UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES users(id) ON DELETE CASCADE,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  deadline TIMESTAMPTZ,
  
  -- Additional fields
  tags TEXT[] DEFAULT '{}',
  attachments JSONB DEFAULT '[]'::jsonb,
  image_urls JSONB DEFAULT '[]'::jsonb,
  video_url VARCHAR(500),
  
  CONSTRAINT ticket_number_format CHECK (ticket_number ~ '^TKT-[0-9]{8}-[0-9]{3}$')
);

-- Indexes for support_tickets
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_by ON support_tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to ON support_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_support_tickets_organization ON support_tickets(organization_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_ticket_number ON support_tickets(ticket_number);

-- Comments for documentation
COMMENT ON TABLE support_tickets IS 'Support tickets created by users for parent, grandparent, children, or descendants';
COMMENT ON COLUMN support_tickets.status IS 'Ticket status: pending, read, in_progress, resolved, closed, cancelled';
COMMENT ON COLUMN support_tickets.priority IS 'Ticket priority: low, medium, high, urgent';
COMMENT ON COLUMN support_tickets.created_by IS 'User who created the ticket';
COMMENT ON COLUMN support_tickets.assigned_to IS 'User to whom the ticket is assigned';
COMMENT ON COLUMN support_tickets.ticket_number IS 'Unique ticket number in format TKT-YYYYMMDD-XXX';
COMMENT ON COLUMN support_tickets.deadline IS 'Deadline for resolving the ticket, set when status changes to in_progress';

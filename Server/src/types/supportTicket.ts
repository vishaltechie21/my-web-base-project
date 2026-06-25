export type TicketStatus = 'pending' | 'in_progress' | 'resolved' | 'closed' | 'cancelled';
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface SupportTicket {
  id: string;
  ticket_number: string;
  subject: string;
  description?: string;
  status: TicketStatus;
  priority: TicketPriority;
  created_by: string;
  assigned_to: string;
  organization_id?: string;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
  closed_at?: string;
  tags?: string[];
  attachments?: any[];
}

export interface TicketMessage {
  id: string;
  ticket_id: string;
  user_id: string;
  message: string;
  attachments?: any[];
  created_at: string;
  updated_at: string;
  is_internal: boolean;
}

export interface CreateTicketData {
  subject: string;
  description?: string;
  priority: TicketPriority;
  assigned_to: string;
  tags?: string[];
  attachments?: any[];
}

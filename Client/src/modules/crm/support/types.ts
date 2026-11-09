export type TicketStatus =
  | "pending"
  | "read"
  | "in_progress"
  | "resolved"
  | "closed"
  | "cancelled";
export type TicketPriority = "low" | "medium" | "high" | "urgent";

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
  deadline?: string;
  tags?: string[];
  attachments?: unknown[];
  image_urls?: string[];
  video_url?: string;
  creator?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  assignee?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export interface TicketMessage {
  id: string;
  ticket_id: string;
  user_id: string;
  message: string;
  attachments?: unknown[];
  created_at: string;
  updated_at: string;
  is_internal: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export interface TicketWithMessages extends SupportTicket {
  messages: TicketMessage[];
}

export interface CreateTicketData {
  subject: string;
  description?: string;
  priority: TicketPriority;
  assigned_to?: string;
  tags?: string[];
  attachments?: unknown[];
  image_urls?: string[];
  video_url?: string;
}

export interface EligibleRecipient {
  id: string;
  name: string;
  email: string;
  role: string;
  designation?: string;
  department?: string;
}

export interface TicketCounts {
  total: number;
  pending: number;
  in_progress: number;
  resolved: number;
  closed: number;
}

export type FeedbackType = 'complaint' | 'suggestion' | 'appreciation' | 'issue';
export type FeedbackPriority = 'low' | 'medium' | 'high';
export type FeedbackStatus = 'new' | 'in_progress' | 'waiting' | 'resolved' | 'closed';
export type FeedbackRecipientType = 'hr' | 'manager' | 'organization' | 'individual';

export interface FeedbackAttachment {
  file_url: string;
  file_name: string;
  file_type: string;
}

export interface FeedbackMessage {
  id: string;
  sender_id: string;
  content: string;
  is_internal: boolean;
  created_at: string;
  attachments?: FeedbackAttachment[];
  
  // Enriched fields (not in DB JSON, but populated by service if needed)
  sender?: {
    id: string;
    full_name: string;
    role?: string;
  };
}

export interface Feedback {
  id: string;
  organization_id: string;
  sender_id: string;
  recipient_type: FeedbackRecipientType;
  recipient_id?: string;
  title: string;
  description: string;
  type: FeedbackType;
  priority: FeedbackPriority;
  status: FeedbackStatus;
  is_anonymous: boolean;
  attachments: FeedbackAttachment[]; // JSONB
  messages: FeedbackMessage[];       // JSONB
  created_at: string;
  updated_at: string;
  rating?: number;
  sender_type?: string;
  metadata?: Record<string, unknown>;
  
  // Joins
  sender?: {
    id: string;
    full_name: string;
    email: string;
    role: string;
  };
  recipient?: {
    id: string;
    full_name: string;
  };
}

export interface CreateFeedbackDTO {
  title: string;
  description: string;
  type: FeedbackType;
  priority: FeedbackPriority;
  recipient_type: FeedbackRecipientType;
  recipient_id?: string;
  is_anonymous?: boolean;
  attachments?: FeedbackAttachment[];
  rating?: number;
  sender_type?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateMessageDTO {
  feedback_id: string;
  content: string;
  is_internal?: boolean;
  attachments?: FeedbackAttachment[];
}

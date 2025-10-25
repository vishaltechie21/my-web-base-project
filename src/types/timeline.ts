export type TimelineEventType = 
  | 'call' 
  | 'email' 
  | 'meeting' 
  | 'status_change' 
  | 'task' 
  | 'document'
  | 'assignment'

export type TimelineEventSubtype = 
  | 'inbound_call'
  | 'outbound_call'
  | 'email_sent'
  | 'email_received'
  | 'meeting_scheduled'
  | 'meeting_completed'
  | 'status_updated'
  | 'task_created'
  | 'task_completed'
  | 'document_uploaded'
  | 'lead_assigned'
  | 'lead_reassigned'

export type TimelineEventOutcome = 
  | 'interested'
  | 'not_interested'
  | 'callback_requested'
  | 'completed'
  | 'no_response'
  | 'wrong_number'
  | 'busy'
  | 'missed'
  | 'other'

export interface TimelineEvent {
  id: string
  lead_id: string
  organization_id: string
  agent_id: string | null
  event_type: TimelineEventType
  event_subtype?: TimelineEventSubtype
  title: string
  description?: string
  metadata: Record<string, any> | null
  event_date: string
  created_at: string
  
  // Rich media support
  attachments?: FileAttachment[]
  recording_url?: string
  duration?: number // in seconds
  
  // Notes attached to this event
  notes?: TimelineNote[]
  
  // Status and outcomes
  outcome?: TimelineEventOutcome
  priority: 'low' | 'normal' | 'high' | 'urgent'
  
  // Visibility control
  is_private: boolean
  visible_to_roles: string[]
  
  // Agent information (populated from join)
  agent?: {
    id: string
    name: string
    email: string
  }
}

// Extended interface for events with notes populated
export interface TimelineEventWithNotes extends TimelineEvent {
  notes: TimelineNote[]
}

export interface FileAttachment {
  id: string
  filename: string
  url: string
  size: number
  type: string
}

export interface TimelineNote {
  id: string
  event_id: string
  content: string
  created_by: string
  created_at: string
  updated_at?: string
  is_private: boolean
  
  // Author information (populated from join)
  author?: {
    id: string
    name: string
    email: string
  }
}

export interface CreateTimelineEventData {
  lead_id: string
  event_type: TimelineEventType
  event_subtype?: TimelineEventSubtype
  title: string
  description?: string
  metadata?: Record<string, any>
  outcome?: TimelineEventOutcome
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  is_private?: boolean
  duration?: number
  attachments?: FileAttachment[]
  agent_id: string
  organization_id: string
}

export interface CreateTimelineNoteData {
  event_id: string
  content: string
  is_private?: boolean
}

export interface TimelineFilter {
  event_types?: TimelineEventType[]
  date_range?: {
    start?: string
    end?: string
  }
  agent_id?: string
  outcome?: TimelineEventOutcome
  priority?: 'low' | 'normal' | 'high' | 'urgent'
}

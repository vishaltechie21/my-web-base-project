import type { Json } from '@shared/types/db'
import type { CrmRole } from '@shared/types/user'

export type TimelineEventType =
  | 'call'
  | 'email'
  | 'whatsapp'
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
  | 'whatsapp_sent'
  | 'whatsapp_received'
  | 'meeting_scheduled'
  | 'meeting_completed'
  | 'status_updated'
  | 'task_created'
  | 'task_updated'
  | 'task_completed'
  | 'document_uploaded'
  | 'lead_assigned'
  | 'lead_reassigned'
  | 'stage_completed'
  | 'stage_skipped'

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
  lead_id: string | null
  organization_id: string
  agent_id: string | null
  event_type: TimelineEventType
  event_subtype?: TimelineEventSubtype
  title: string
  description?: string
  metadata: Json | null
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
  entity_type?: string | null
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
  event_subtype: TimelineEventSubtype
  title: string
  description?: string
  metadata?: Json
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

// Task-specific types
export type TaskType = 'call' | 'meeting' | 'email'
export type TaskStatus = 'open' | 'closed'
export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface TaskMetadata {
  task_type: TaskType
  task_status: TaskStatus
  task_priority: TaskPriority
  task_subject: string
  meeting_date?: string // ISO string for meeting tasks
  meeting_time?: string // Time in HH:MM format
  due_date?: string // ISO string
  due_time?: string // Time in HH:MM format
  assigned_to?: string // User ID
  completed_at?: string // ISO string when task is closed
  completed_by?: string // User ID of the person who closed the task
  completed_by_name?: string | null
  completed_by_role?: CrmRole | null
}

export interface CreateTaskData {
  lead_id: string
  task_type: TaskType
  task_subject: string
  description?: string
  task_priority: TaskPriority
  meeting_date?: string
  meeting_time?: string
  due_date?: string
  due_time?: string
  assigned_to?: string
  agent_id: string
  organization_id: string
}

export interface TaskWithDetails extends TimelineEvent {
  task_metadata: TaskMetadata
  creator_name: string
  creator_role: string
  lead_name?: string
  assigned_agent_id?: string | null
  assigned_agent_name?: string | null
  assigned_agent_role?: CrmRole | null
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

export type TimelineEventType =
    | 'call'
    | 'email'
    | 'meeting'
    | 'status_change'
    | 'task'
    | 'document'
    | 'assignment';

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
    | 'lead_reassigned';

export type TimelineEventOutcome =
    | 'successful'
    | 'unsuccessful'
    | 'no_answer'
    | 'busy'
    | 'voicemail'
    | 'callback_requested'
    | 'not_interested'
    | 'interested'
    | 'follow_up_required'
    | null;

export type TimelineEventPriority = 'low' | 'normal' | 'high' | 'urgent' | null;

export interface TimelineEvent {
    id: string;
    lead_id: string;
    event_type: TimelineEventType;
    event_subtype: TimelineEventSubtype;
    title: string;
    description?: string | null;
    metadata?: Record<string, any> | null;
    outcome?: TimelineEventOutcome;
    priority?: TimelineEventPriority;
    is_private?: boolean | null;
    duration?: number | null;
    event_date?: string | null;
    created_at?: string;
    updated_at?: string;
    agent_id: string;
    organization_id: string;
}

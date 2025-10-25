import { supabase } from '../../supabase/lib/supabase'
import { TimelineService } from '../services/timelineService'
import type { CreateTimelineEventData, TimelineEventType, TimelineEventSubtype } from '../types/timeline'

export interface AutoTimelineEventData {
  leadId: string
  eventType: TimelineEventType
  eventSubtype?: TimelineEventSubtype
  title: string
  description: string
  metadata?: Record<string, any>
  outcome?: string
  duration?: number
}

/**
 * Automatically create a timeline event when an agent performs an action
 */
export async function createAutoTimelineEvent(data: AutoTimelineEventData): Promise<void> {
  try {
    // Get current user profile from localStorage session
    const savedSession = localStorage.getItem('user_session')
    if (!savedSession) {
      console.error('No user session found')
      return
    }

    let userId: string | null = null
    try {
      const parsed = JSON.parse(savedSession)
      userId = parsed.user_id
    } catch (e) {
      console.error('Error parsing session:', e)
      return
    }

    if (!userId) {
      console.error('No user ID found in session')
      return
    }

    // Get user profile to get agent details
    const { data: profile } = await supabase
      .from('users')
      .select('id, name, email, role, organization_id')
      .eq('id', userId)
      .single()

    if (!profile) {
      console.error('User profile not found')
      return
    }

    // Create timeline event data
    const timelineEventData: CreateTimelineEventData = {
      lead_id: data.leadId,
      event_type: data.eventType,
      event_subtype: data.eventSubtype,
      title: data.title,
      description: data.description,
      metadata: data.metadata || {},
      outcome: data.outcome as any,
      priority: 'normal',
      is_private: false,
      duration: data.duration,
      agent_id: profile.id,
      organization_id: profile.organization_id
    }

    // Create timeline event in database
    const response = await TimelineService.createTimelineEvent(timelineEventData)
    
    if (response.error) {
      console.error('Error creating timeline event:', response.error)
      return
    }
    
    // Dispatch custom event to notify timeline components to refresh
    window.dispatchEvent(new CustomEvent('timelineEventCreated', {
      detail: { leadId: data.leadId, event: response.data }
    }))
    
    console.log('Timeline event created successfully:', response.data)
  } catch (error) {
    console.error('Error creating timeline event:', error)
  }
}

/**
 * Create timeline event for call actions
 */
export async function createCallTimelineEvent(
  leadId: string, 
  phoneNumber: string, 
  callType: 'outbound' | 'inbound' = 'outbound',
  outcome?: string,
  duration?: number
): Promise<void> {
  await createAutoTimelineEvent({
    leadId,
    eventType: 'call',
    eventSubtype: callType === 'outbound' ? 'outbound_call' : 'inbound_call',
    title: `${callType === 'outbound' ? 'Outbound' : 'Inbound'} Call`,
    description: `${callType === 'outbound' ? 'Called' : 'Received call from'} ${phoneNumber}`,
    metadata: {
      phone_number: phoneNumber,
      call_type: callType
    },
    outcome,
    duration
  })
}

/**
 * Create timeline event for WhatsApp actions
 */
export async function createWhatsAppTimelineEvent(
  leadId: string, 
  phoneNumber: string, 
  action: 'message_sent' | 'message_received' = 'message_sent',
  messageContent?: string
): Promise<void> {
  await createAutoTimelineEvent({
    leadId,
    eventType: 'email', // Using email type for WhatsApp messages
    eventSubtype: action === 'message_sent' ? 'email_sent' : 'email_received',
    title: `WhatsApp ${action === 'message_sent' ? 'Message Sent' : 'Message Received'}`,
    description: `${action === 'message_sent' ? 'Sent WhatsApp message to' : 'Received WhatsApp message from'} ${phoneNumber}`,
    metadata: {
      phone_number: phoneNumber,
      platform: 'whatsapp',
      message_content: messageContent
    }
  })
}

/**
 * Clear all timeline events for a specific lead
 */
export async function clearTimelineEvents(leadId: string): Promise<boolean> {
  try {
    // Get all events for the lead
    const response = await TimelineService.getTimelineEvents(leadId)
    
    if (response.error) {
      console.error('Error fetching timeline events for deletion:', response.error)
      return false
    }
    
    // Delete each event (this will cascade delete notes)
    const deletePromises = response.data?.map(event => 
      TimelineService.deleteTimelineEvent(event.id)
    ) || []
    
    const results = await Promise.all(deletePromises)
    const successCount = results.filter(result => result.data).length
    
    console.log(`Cleared ${successCount} timeline events for lead: ${leadId}`)
    return successCount > 0
  } catch (error) {
    console.error('Error clearing timeline events:', error)
    return false
  }
}

/**
 * Clear all timeline events from localStorage (legacy function for migration)
 */
export function clearAllTimelineEventsFromStorage(): void {
  const keys = Object.keys(localStorage)
  const timelineKeys = keys.filter(key => key.startsWith('timeline_'))
  
  timelineKeys.forEach(key => {
    localStorage.removeItem(key)
  })
  
  console.log(`Cleared ${timelineKeys.length} timeline event sets from localStorage`)
}

/**
 * Create timeline event for email actions
 */
export async function createEmailTimelineEvent(
  leadId: string, 
  emailAddress: string, 
  action: 'email_sent' | 'email_received' = 'email_sent',
  subject?: string
): Promise<void> {
  await createAutoTimelineEvent({
    leadId,
    eventType: 'email',
    eventSubtype: action,
    title: `Email ${action === 'email_sent' ? 'Sent' : 'Received'}`,
    description: `${action === 'email_sent' ? 'Sent email to' : 'Received email from'} ${emailAddress}`,
    metadata: {
      email_address: emailAddress,
      subject: subject
    }
  })
}

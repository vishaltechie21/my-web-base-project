import { supabase } from '../../supabase/lib/supabase'
import { timelineService, type TimelineEventWithNotes } from '../services/timelineService'
import type { Json } from '../../supabase/types/database.types'
import type { TimelineEventType, TimelineEventSubtype, TimelineEventOutcome } from '../types/timeline'

export interface AutoTimelineEventData {
  leadId: string
  eventType: TimelineEventType
  eventSubtype?: TimelineEventSubtype
  title: string
  description: string
  metadata?: Record<string, unknown> | null
  outcome?: TimelineEventOutcome
  duration?: number
}

/**
 * Automatically create a timeline event when an agent performs an action
 */
export async function createAutoTimelineEvent(data: AutoTimelineEventData): Promise<void> {
  try {
    // Get current user profile from localStorage session or Supabase auth
    let userId: string | null = null
    const savedSession = localStorage.getItem('user_session')

    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession)
        userId = parsed.user_id
      } catch (e) {
        console.error('Error parsing session:', e)
      }
    }

    // Fallback to Supabase auth if needed
    if (!userId) {
      const { data: { user } } = await supabase.auth.getUser()
      userId = user?.id || null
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
    const timelineEventData = {
      lead_id: data.leadId,
      event_type: data.eventType,
      event_subtype: (data.eventSubtype || 'outbound_call') as 'outbound_call' | 'inbound_call' | 'email_sent' | 'email_received' | 'meeting_scheduled' | 'meeting_completed' | 'status_updated' | 'task_created' | 'task_completed' | 'document_uploaded' | 'lead_assigned' | 'lead_reassigned',
      title: data.title,
      description: data.description,
      metadata: (data.metadata ?? null) as Json,
      outcome: data.outcome,
      priority: 'normal' as const,
      is_private: false,
      duration: data.duration,
      event_date: new Date().toISOString()
    }

    // Create timeline event in database
    const eventId = await timelineService.createTimelineEvent(timelineEventData)

    if (!eventId) {
      console.error('Error creating timeline event: No event ID returned')
      return
    }

    // Dispatch custom event to notify timeline components to refresh
    window.dispatchEvent(new CustomEvent('timelineEventCreated', {
      detail: {
        leadId: data.leadId,
        eventId,
        eventType: data.eventType,
        eventSubtype: data.eventSubtype
      }
    }))

    console.log('Timeline event created successfully:', eventId)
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
  const baseMetadata: Record<string, unknown> = {
    phone_number: phoneNumber,
    call_type: callType
  }

  const allowedOutcomes: TimelineEventOutcome[] = [
    'interested',
    'not_interested',
    'callback_requested',
    'completed',
    'no_response',
    'wrong_number',
    'busy',
    'missed',
    'other'
  ]

  let normalizedOutcome: TimelineEventOutcome | undefined
  const metadata: Record<string, unknown> = { ...baseMetadata }

  if (outcome) {
    if (allowedOutcomes.includes(outcome as TimelineEventOutcome)) {
      normalizedOutcome = outcome as TimelineEventOutcome
    } else {
      // Preserve unexpected outcomes in metadata while keeping the stored outcome enum-safe
      metadata.raw_outcome = outcome
    }
  }

  await createAutoTimelineEvent({
    leadId,
    eventType: 'call',
    eventSubtype: callType === 'outbound' ? 'outbound_call' : 'inbound_call',
    title: `${callType === 'outbound' ? 'Outbound' : 'Inbound'} Call`,
    description: `${callType === 'outbound' ? 'Called' : 'Received call from'} ${phoneNumber}`,
    metadata,
    outcome: normalizedOutcome,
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
    const events = await timelineService.getLeadTimelineEvents(leadId)

    if (!events || events.length === 0) {
      console.log('No timeline events found for lead:', leadId)
      return true
    }

    // Delete each event (this will cascade delete notes)
    const deletePromises = events.map((event: TimelineEventWithNotes) =>
      timelineService.deleteTimelineEvent(event.id)
    ) || []

    const results = await Promise.all(deletePromises)
    const successCount = results.length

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

/**
 * Detect which fields changed between old and new lead data
 */
function detectChangedFields(
  oldData: Record<string, unknown>,
  newData: Record<string, unknown>
): { fields: string[], sections: string[] } {
  const fields: string[] = []
  const sections = new Set<string>()

  // Define field to section mapping
  const fieldToSection: Record<string, string> = {
    salutation: 'Personal Information',
    first_name: 'Personal Information',
    last_name: 'Personal Information',
    full_name: 'Personal Information',
    title: 'Personal Information',
    email: 'Personal Information',
    secondary_email: 'Personal Information',
    phone: 'Personal Information',
    mobile: 'Personal Information',
    date_of_birth: 'Personal Information',
    fax: 'Personal Information',
    company: 'Company Information',
    industry: 'Company Information',
    website: 'Company Information',
    web_page: 'Company Information',
    street: 'Address Information',
    city: 'Address Information',
    state: 'Address Information',
    postal_code: 'Address Information',
    country: 'Address Information',
    twitter: 'Social Media & Communication',
    skype_id: 'Social Media & Communication',
    email_opt_out: 'Social Media & Communication',
    status: 'Lead Details',
    priority: 'Lead Details',
    currency: 'Lead Details',
    private: 'Lead Details',
    description: 'Other'
  }

  // Check each field
  Object.keys(newData).forEach(key => {
    if (newData[key] !== oldData[key]) {
      fields.push(key)
      const section = fieldToSection[key] || 'Other'
      sections.add(section)
    }
  })

  return {
    fields: fields,
    sections: Array.from(sections)
  }
}

/**
 * Create timeline event when a lead is updated
 */
export async function createLeadUpdateTimelineEvent(
  leadId: string,
  oldData: Record<string, unknown>,
  newData: Record<string, unknown>
): Promise<void> {
  try {
    const { fields, sections } = detectChangedFields(oldData, newData)

    if (fields.length === 0) {
      console.log('No fields changed, skipping timeline event')
      return
    }

    // Get current user from session or Supabase auth
    let userId: string | null = null
    const savedSession = localStorage.getItem('user_session')

    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession)
        userId = parsed.user_id
      } catch (e) {
        console.error('Error parsing session:', e)
      }
    }

    if (!userId) {
      const { data: { user } } = await supabase.auth.getUser()
      userId = user?.id || null
    }

    if (!userId) {
      console.error('No user ID found')
      return
    }

    // Get user details
    const { data: profile } = await supabase
      .from('users')
      .select('id, name, email, role, organization_id')
      .eq('id', userId)
      .single()

    if (!profile) {
      console.error('User profile not found')
      return
    }

    // Create descriptive message with special handling for status changes
    let description: string
    const metadata: Record<string, unknown> = {
      updated_by: profile.name,
      updated_fields: fields,
      updated_sections: sections,
      updated_at: new Date().toISOString()
    }

    // Store old and new values for description field if it changed
    if (fields.includes('description')) {
      metadata.old_description = (oldData.description as string) || ''
      metadata.new_description = (newData.description as string) || ''
    }

    // Special handling for status field changes
    if (fields.includes('status') && fields.length === 1) {
      // Only status changed - show "from X to Y" format
      const oldStatus = (oldData.status as string) || 'Not Set'
      const newStatus = (newData.status as string) || 'Not Set'
      description = `Status changed from "${oldStatus}" to "${newStatus}"`
      metadata.old_status = oldStatus
      metadata.new_status = newStatus
    } else if (fields.includes('status')) {
      // Status changed along with other fields - include status change prominently
      const oldStatus = (oldData.status as string) || 'Not Set'
      const newStatus = (newData.status as string) || 'Not Set'
      const otherFields = fields.filter(f => f !== 'status')
      const otherFieldsText = otherFields.length <= 4
        ? otherFields.map(f => f.replace(/_/g, ' ')).join(', ')
        : `${otherFields.slice(0, 4).map(f => f.replace(/_/g, ' ')).join(', ')} and ${otherFields.length - 4} more`

      description = `Status changed from "${oldStatus}" to "${newStatus}". Also updated: ${otherFieldsText}`
      metadata.old_status = oldStatus
      metadata.new_status = newStatus
    } else {
      // No status change - use original format
      const sectionsText = sections.length === 1
        ? sections[0]
        : `${sections.slice(0, -1).join(', ')} and ${sections[sections.length - 1]}`

      const fieldsText = fields.length <= 5
        ? fields.map(f => f.replace(/_/g, ' ')).join(', ')
        : `${fields.slice(0, 5).map(f => f.replace(/_/g, ' ')).join(', ')} and ${fields.length - 5} more`

      description = `Updated ${sectionsText}. Changed fields: ${fieldsText}`
    }

    await createAutoTimelineEvent({
      leadId,
      eventType: 'status_change',
      eventSubtype: 'status_updated',
      title: 'Lead Updated',
      description,
      metadata
    })

    console.log('Lead update timeline event created')
  } catch (error) {
    console.error('Error creating lead update timeline event:', error)
  }
}

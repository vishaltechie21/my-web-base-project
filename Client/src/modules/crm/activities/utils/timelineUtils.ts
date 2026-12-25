import { timelineService, type TimelineEventWithNotes } from '@shared/api/timelineService'
import { UserService } from '@shared/api/userService'
import { API_BASE_URL, getAuthHeaders, readStoredSessionRaw } from '@core/http/api'
import type { TimelineEventType, TimelineEventSubtype, TimelineEventOutcome } from '@shared/types/activities'

/** Resolve display name for timeline actor without users.view (uses session, then /api/users/me). */
async function resolveCurrentActorName(): Promise<string> {
  try {
    const savedSession = readStoredSessionRaw()
    if (savedSession) {
      const parsed = JSON.parse(savedSession) as { name?: string }
      const sessionName = parsed.name?.trim()
      if (sessionName) {
        return sessionName
      }
    }
  } catch (error) {
    console.error('Error parsing session for timeline actor:', error)
  }

  try {
    const profile = await UserService.getCurrentUserProfile()
    return profile.name?.trim() || 'Unknown User'
  } catch (error) {
    console.error('Error resolving timeline actor name:', error)
    return 'Unknown User'
  }
}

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
    // Use the backend API instead of direct database calls
    const response = await fetch(`${API_BASE_URL}/api/timeline/events`, {
      method: 'POST',
      headers: {
        ...getAuthHeaders(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        lead_id: data.leadId,
        event_type: data.eventType,
        event_subtype: data.eventSubtype,
        title: data.title,
        description: data.description,
        metadata: data.metadata,
        outcome: data.outcome,
        duration: data.duration
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create auto timeline event');
    }

    console.log('Auto timeline event created successfully');

    // Dispatch custom event to notify timeline components to refresh
    window.dispatchEvent(new CustomEvent('timelineEventCreated', {
      detail: {
        leadId: data.leadId,
        eventType: data.eventType,
        eventSubtype: data.eventSubtype
      }
    }));
  } catch (error) {
    console.error('Error creating auto timeline event:', error);
    // Don't throw - timeline events are supplementary, shouldn't break main flow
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
    eventType: 'whatsapp',
    eventSubtype: action === 'message_sent' ? 'whatsapp_sent' : 'whatsapp_received',
    title: `WhatsApp ${action === 'message_sent' ? 'Message Sent' : 'Message Received'}`,
    description: messageContent || `${action === 'message_sent' ? 'Sent WhatsApp message to' : 'Received WhatsApp message from'} ${phoneNumber}`,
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
      return true
    }

    // Delete each event (this will cascade delete notes)
    const deletePromises = events.map((event: TimelineEventWithNotes) =>
      timelineService.deleteTimelineEvent(event.id)
    ) || []

    const results = await Promise.all(deletePromises)
    const successCount = results.length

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
 * Fields we track for lead/deal update timeline (ignores relation/join noise on lead objects).
 */
const LEAD_TRACKED_FIELDS = [
  'salutation', 'first_name', 'last_name', 'full_name', 'title', 'email', 'secondary_email',
  'phone', 'mobile', 'date_of_birth', 'fax', 'company', 'industry', 'website', 'web_page',
  'street', 'city', 'state', 'postal_code', 'country', 'twitter', 'skype_id', 'email_opt_out',
  'status', 'priority', 'currency', 'private', 'description', 'message', 'date', 'time',
  'project_interested', 'number_of_visitor', 'purpose_of_buying', 'interested_in_location',
  'deal_stage', 'deal_value', 'deal_start_date', 'deal_end_date', 'deal_loss_reason',
  'plot_id', 'plot_ids', 'primary_plot_id', 'form_data', 'lead_source', 'subsource',
  'assigned_to', 'area_in_yards', 'location', 'subject', 'form_name'
] as const

const FIELD_LABELS: Record<string, string> = {
  salutation: 'Salutation',
  first_name: 'First Name',
  last_name: 'Last Name',
  full_name: 'Full Name',
  title: 'Title',
  email: 'Email',
  secondary_email: 'Secondary Email',
  phone: 'Phone',
  mobile: 'Mobile',
  date_of_birth: 'Date of Birth',
  fax: 'Fax',
  company: 'Company',
  industry: 'Industry',
  website: 'Website',
  web_page: 'Web Page',
  street: 'Street',
  city: 'City',
  state: 'State',
  postal_code: 'Postal Code',
  country: 'Country',
  twitter: 'Twitter',
  skype_id: 'WhatsApp',
  email_opt_out: 'Email Opt Out',
  status: 'Status',
  priority: 'Priority',
  currency: 'Currency',
  private: 'Private',
  description: 'Description',
  message: 'Message',
  date: 'Date',
  time: 'Time',
  project_interested: 'Project Interested',
  number_of_visitor: 'Number of Visitors',
  purpose_of_buying: 'Purpose of Buying',
  interested_in_location: 'Interested Location',
  deal_stage: 'Deal Stage',
  deal_value: 'Deal Value',
  deal_start_date: 'Deal Start Date',
  deal_end_date: 'Deal End Date',
  deal_loss_reason: 'Loss Reason',
  plot_id: 'Plot',
  plot_ids: 'Plots',
  primary_plot_id: 'Primary Plot',
  form_data: 'Form Data',
  lead_source: 'Lead Source',
  subsource: 'Sub Source',
  assigned_to: 'Assigned To',
  area_in_yards: 'Area (Yards)',
  location: 'Location',
  subject: 'Subject',
  form_name: 'Form Name'
}

export interface LeadFieldChange {
  field: string
  label: string
  old_value: string
  new_value: string
}

const PHONE_FIELDS = new Set(['phone', 'mobile', 'skype_id'])

function normalizePhoneForCompare(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  return String(value).replace(/\D/g, '')
}

function normalizeForCompare(value: unknown, field: string): unknown {
  if (value === undefined || value === null || value === '') return null

  if (PHONE_FIELDS.has(field)) {
    return normalizePhoneForCompare(value)
  }

  if (field === 'plot_ids' && Array.isArray(value)) {
    return JSON.stringify([...value].map(String).sort())
  }

  if (field === 'form_data' && typeof value === 'object' && value !== null) {
    return JSON.stringify(value)
  }

  if (typeof value === 'boolean' || typeof value === 'number') {
    return value
  }

  if (typeof value === 'string') {
    return value.trim()
  }

  if (Array.isArray(value)) {
    return JSON.stringify([...value].map(String).sort())
  }

  if (typeof value === 'object') {
    return JSON.stringify(value)
  }

  return value
}

function valuesAreEqual(oldValue: unknown, newValue: unknown, field: string): boolean {
  return normalizeForCompare(oldValue, field) === normalizeForCompare(newValue, field)
}

function formatValueForDisplay(value: unknown, field: string): string {
  if (value === undefined || value === null || value === '') {
    return '(empty)'
  }

  if (field === 'email_opt_out' || field === 'private' || typeof value === 'boolean') {
    return value ? 'Yes' : 'No'
  }

  if (field === 'plot_ids' && Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : '(empty)'
  }

  if (field === 'form_data' && typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) return '(empty)'
    return entries.map(([k, v]) => `${k}: ${v ?? ''}`).join('; ')
  }

  if (typeof value === 'object') {
    return JSON.stringify(value)
  }

  return String(value)
}

function truncateForTimeline(text: string, max = 120): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= max) return normalized
  return `${normalized.slice(0, max)}…`
}

function detectChangedFields(
  oldData: Record<string, unknown>,
  newData: Record<string, unknown>
): string[] {
  const fields: string[] = []

  for (const key of LEAD_TRACKED_FIELDS) {
    if (!valuesAreEqual(oldData[key], newData[key], key)) {
      fields.push(key)
    }
  }

  return fields
}

const FIELD_TO_SECTION: Record<string, string> = {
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
  deal_stage: 'Deal Details',
  deal_value: 'Deal Details',
  deal_start_date: 'Deal Details',
  deal_end_date: 'Deal Details',
  deal_loss_reason: 'Deal Details',
  plot_id: 'Inventory',
  plot_ids: 'Inventory',
  primary_plot_id: 'Inventory',
  form_data: 'Form Data',
  form_name: 'Form Data',
  lead_source: 'Lead Details',
  subsource: 'Lead Details',
  assigned_to: 'Assignment',
  project_interested: 'Other',
  number_of_visitor: 'Other',
  purpose_of_buying: 'Other',
  interested_in_location: 'Other',
  description: 'Other',
  message: 'Other',
  date: 'Other',
  time: 'Other',
  area_in_yards: 'Other',
  location: 'Other',
  subject: 'Other'
}

function formatSectionsList(sections: string[]): string {
  if (sections.length === 0) return 'Lead Details'
  if (sections.length === 1) return sections[0]
  if (sections.length === 2) return `${sections[0]} and ${sections[1]}`
  return `${sections.slice(0, -1).join(', ')} and ${sections[sections.length - 1]}`
}

function buildFieldChanges(
  oldData: Record<string, unknown>,
  newData: Record<string, unknown>,
  fields: string[]
): LeadFieldChange[] {
  return fields.map((field) => ({
    field,
    label: FIELD_LABELS[field] || field.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    old_value: formatValueForDisplay(oldData[field], field),
    new_value: formatValueForDisplay(newData[field], field)
  }))
}

function buildUpdateDescription(changes: LeadFieldChange[]): string {
  if (changes.length === 0) return ''

  const sections = Array.from(
    new Set(changes.map((change) => FIELD_TO_SECTION[change.field] || 'Other'))
  )
  const sectionsText = formatSectionsList(sections)

  const fieldsSummary = changes
    .map((change) => change.label.toLowerCase())
    .join(', ')

  const changeDetails = changes
    .map(
      (change) =>
        `${change.label} changed from "${truncateForTimeline(change.old_value)}" to "${truncateForTimeline(change.new_value)}"`
    )
    .join('. ')

  return `Updated ${sectionsText}. Changed fields: ${fieldsSummary}. ${changeDetails}.`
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
    const fields = detectChangedFields(oldData, newData)

    if (fields.length === 0) {
      return
    }

    const actorName = await resolveCurrentActorName()
    const fieldChanges = buildFieldChanges(oldData, newData, fields)
    const description = buildUpdateDescription(fieldChanges)

    const sections = Array.from(
      new Set(fieldChanges.map((change) => FIELD_TO_SECTION[change.field] || 'Other'))
    )

    const metadata: Record<string, unknown> = {
      updated_by: actorName,
      updated_fields: fields,
      updated_sections: sections,
      field_changes: fieldChanges,
      updated_at: new Date().toISOString()
    }

    const statusChange = fieldChanges.find((change) => change.field === 'status')
    if (statusChange) {
      metadata.old_status = statusChange.old_value === '(empty)' ? 'Not Set' : statusChange.old_value
      metadata.new_status = statusChange.new_value === '(empty)' ? 'Not Set' : statusChange.new_value
    }

    const descriptionChange = fieldChanges.find((change) => change.field === 'description')
    if (descriptionChange) {
      metadata.old_description = descriptionChange.old_value === '(empty)' ? '' : descriptionChange.old_value
      metadata.new_description = descriptionChange.new_value === '(empty)' ? '' : descriptionChange.new_value
    }

    const title =
      fieldChanges.length === 1
        ? `${fieldChanges[0].label} Updated`
        : 'Lead Updated'

    await createAutoTimelineEvent({
      leadId,
      eventType: 'status_change',
      eventSubtype: 'status_updated',
      title,
      description,
      metadata
    })

  } catch (error) {
    console.error('Error creating lead update timeline event:', error)
  }
}

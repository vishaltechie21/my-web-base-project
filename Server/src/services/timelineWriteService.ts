import { supabase } from '../config/database.js'
import { LeadsService } from './leadsService.js'

export type CreateTimelineEventBody = {
  lead_id: string
  event_type: string
  event_subtype: string
  title: string
  description?: string | null
  metadata?: Record<string, unknown>
  outcome?: string | null
  priority?: string
  is_private?: boolean
  duration?: number | null
}

export type AddTimelineNoteBody = {
  content: string
  is_private?: boolean
}

export class TimelineWriteService {
  private static async verifyEventAccess(
    leadId: string,
    entityType: string,
    userId: string,
    userRole: string,
    organizationId: string | null
  ) {
    if (entityType === 'job_application') {
      const { JobApplicationService } = await import('./jobApplicationService.js')
      await JobApplicationService.getById(leadId, userId, userRole)
    } else if (entityType === 'recruitment') {
      const { RecruitmentService } = await import('./recruitmentService.js')
      await RecruitmentService.getById(leadId, userId, userRole)
    } else {
      await LeadsService.getLeadById(leadId, userRole, userId, organizationId)
    }
  }

  static async createEvent(
    body: CreateTimelineEventBody,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<string> {
    const { lead_id: leadId, event_type, entity_type } = body as any
    if (!leadId) throw new Error('lead_id is required')

    await this.verifyEventAccess(leadId, entity_type || 'lead', userId, userRole, organizationId ?? null)

    const { data: userProfile, error: userError } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', userId)
      .single()

    if (userError || !userProfile) {
      throw new Error('User profile not found')
    }

    let resolvedOrgId = userProfile.organization_id as string | null
    if (!resolvedOrgId && (!entity_type || entity_type === 'lead')) {
      const { data: leadRow } = await supabase.from('leads').select('organization_id').eq('id', leadId).single()
      resolvedOrgId = (leadRow?.organization_id as string) || userId
    } else if (!resolvedOrgId) {
      // For recruitment or job_application we could look up their org id, but usually the user Profile is sufficient.
      resolvedOrgId = userId
    }

    if (!resolvedOrgId) {
      throw new Error('Unable to determine organization for timeline event')
    }

    // Allowed values in database constraint
    const ALLOWED_EVENT_TYPES = ['call', 'email', 'meeting', 'status_change', 'task', 'document', 'assignment']
    const ALLOWED_EVENT_SUBTYPES = [
      'inbound_call',
      'outbound_call',
      'email_sent',
      'email_received',
      'meeting_scheduled',
      'meeting_completed',
      'status_updated',
      'task_created',
      'task_completed',
      'document_uploaded',
      'lead_assigned',
      'lead_reassigned'
    ]

    let resolvedType = body.event_type
    let resolvedSubtype = body.event_subtype

    // Map whatsapp type to call since it is not in the db check constraints
    if (resolvedType === 'whatsapp') {
      resolvedType = 'call'
      if (resolvedSubtype === 'whatsapp_sent') resolvedSubtype = 'outbound_call'
      else if (resolvedSubtype === 'whatsapp_received') resolvedSubtype = 'inbound_call'
    }

    // Map task_updated to status_updated
    if (resolvedSubtype === 'task_updated') {
      resolvedSubtype = 'status_updated'
    }

    // Fallback unrecognized event types to status_change
    if (!resolvedType || !ALLOWED_EVENT_TYPES.includes(resolvedType)) {
      resolvedType = 'status_change'
    }

    // Fallback unrecognized event subtypes to matching default subtypes for event type
    if (!resolvedSubtype || !ALLOWED_EVENT_SUBTYPES.includes(resolvedSubtype)) {
      if (resolvedType === 'call') resolvedSubtype = 'outbound_call'
      else if (resolvedType === 'email') resolvedSubtype = 'email_sent'
      else if (resolvedType === 'meeting') resolvedSubtype = 'meeting_scheduled'
      else if (resolvedType === 'task') resolvedSubtype = 'task_created'
      else if (resolvedType === 'assignment') resolvedSubtype = 'lead_assigned'
      else resolvedSubtype = 'status_updated'
    }

    const now = new Date().toISOString()
    const { data, error } = await supabase
      .from('timeline_events')
      .insert({
        lead_id: leadId,
        entity_type: entity_type || 'lead',
        event_type: body.event_type,
        event_subtype: body.event_subtype,
        title: body.title,
        description: body.description ?? null,
        metadata: (body.metadata ?? {}) as Record<string, unknown>,
        outcome: body.outcome ?? null,
        priority: (body.priority as 'low' | 'normal' | 'high' | 'urgent') || 'normal',
        is_private: body.is_private ?? false,
        duration: body.duration ?? null,
        event_date: now,
        agent_id: userId,
        organization_id: resolvedOrgId
      })
      .select('id')
      .single()

    if (error || !data) {
      throw new Error(error?.message || 'Failed to create timeline event')
    }
    return data.id as string
  }

  static async addNote(
    eventId: string,
    noteBody: AddTimelineNoteBody,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<string> {
    const { data: eventRow, error: eventError } = await supabase
      .from('timeline_events')
      .select('lead_id, entity_type')
      .eq('id', eventId)
      .single()

    if (eventError || !eventRow?.lead_id) {
      throw new Error('Timeline event not found')
    }

    await this.verifyEventAccess(eventRow.lead_id as string, (eventRow.entity_type as string) || 'lead', userId, userRole, organizationId ?? null)

    const { data, error } = await supabase
      .from('timeline_notes')
      .insert({
        event_id: eventId,
        content: noteBody.content,
        created_by: userId,
        is_private: noteBody.is_private ?? false
      })
      .select('id')
      .single()

    if (error || !data) {
      throw new Error(error?.message || 'Failed to add timeline note')
    }
    return data.id as string
  }

  static async updateEvent(
    eventId: string,
    updates: { metadata?: Record<string, unknown>; description?: string | null; title?: string },
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<void> {
    const { data: row, error: fetchErr } = await supabase
      .from('timeline_events')
      .select('lead_id, entity_type')
      .eq('id', eventId)
      .single()

    if (fetchErr || !row?.lead_id) {
      throw new Error('Timeline event not found')
    }

    await this.verifyEventAccess(row.lead_id as string, (row.entity_type as string) || 'lead', userId, userRole, organizationId ?? null)

    const payload: Record<string, unknown> = {}
    if (updates.metadata !== undefined) payload.metadata = updates.metadata
    if (updates.description !== undefined) payload.description = updates.description
    if (updates.title !== undefined) payload.title = updates.title

    const { error } = await supabase.from('timeline_events').update(payload).eq('id', eventId)
    if (error) {
      throw new Error(error.message)
    }
  }

  static async expirePendingReopenRequestsForLead(
    leadId: string,
    expiredReason: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<void> {
    await this.verifyEventAccess(leadId, 'lead', userId, userRole, organizationId ?? null)

    const { data: reopenEvents, error: reopenError } = await supabase
      .from('timeline_events')
      .select('id, metadata')
      .eq('lead_id', leadId)
      .eq('title', 'Deal Reopen Request')

    if (reopenError) {
      console.error('expirePendingReopenRequestsForLead fetch:', reopenError)
      return
    }

    const nowIso = new Date().toISOString()
    const eventsToExpire =
      reopenEvents?.filter((event) => {
        if (!event.metadata || typeof event.metadata !== 'object') return false
        const metadata = event.metadata as Record<string, unknown>
        return metadata.status === 'pending'
      }) || []

    for (const event of eventsToExpire) {
      const metadata = (event.metadata as Record<string, unknown>) || {}
      const updatedMetadata = {
        ...metadata,
        status: 'expired',
        expired_at: nowIso,
        expired_reason: expiredReason
      }
      const { error } = await supabase
        .from('timeline_events')
        .update({ metadata: updatedMetadata })
        .eq('id', event.id as string)
      if (error) {
        console.error('Failed to expire reopen event', event.id, error)
      }
    }
  }

  static async deleteEvent(
    eventId: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<void> {
    const { data: row, error: fetchErr } = await supabase
      .from('timeline_events')
      .select('lead_id, entity_type')
      .eq('id', eventId)
      .single()

    if (fetchErr || !row?.lead_id) {
      throw new Error('Timeline event not found')
    }

    await this.verifyEventAccess(row.lead_id as string, (row.entity_type as string) || 'lead', userId, userRole, organizationId ?? null)

    const { error } = await supabase.from('timeline_events').delete().eq('id', eventId)
    if (error) {
      throw new Error(error.message)
    }
  }

  static async updateNote(
    noteId: string,
    updates: { content?: string; is_private?: boolean },
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<void> {
    const { data: noteRow, error: noteErr } = await supabase
      .from('timeline_notes')
      .select('event_id, created_by')
      .eq('id', noteId)
      .single()

    if (noteErr || !noteRow) throw new Error('Note not found')

    const { data: eventRow } = await supabase
      .from('timeline_events')
      .select('lead_id, entity_type')
      .eq('id', noteRow.event_id as string)
      .single()
    
    if (eventRow?.lead_id) {
      await this.verifyEventAccess(eventRow.lead_id as string, (eventRow.entity_type as string) || 'lead', userId, userRole, organizationId ?? null)
    }

    const { error } = await supabase.from('timeline_notes').update(updates).eq('id', noteId)
    if (error) throw new Error(error.message)
  }

  static async deleteNote(
    noteId: string,
    userId: string,
    userRole: string,
    organizationId?: string | null
  ): Promise<void> {
    const { data: noteRow, error: noteErr } = await supabase
      .from('timeline_notes')
      .select('event_id')
      .eq('id', noteId)
      .single()

    if (noteErr || !noteRow) throw new Error('Note not found')

    const { data: eventRow } = await supabase
      .from('timeline_events')
      .select('lead_id, entity_type')
      .eq('id', noteRow.event_id as string)
      .single()
    
    if (eventRow?.lead_id) {
      await this.verifyEventAccess(eventRow.lead_id as string, (eventRow.entity_type as string) || 'lead', userId, userRole, organizationId ?? null)
    }

    const { error } = await supabase.from('timeline_notes').delete().eq('id', noteId)
    if (error) throw new Error(error.message)
  }
}

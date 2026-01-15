import { supabase } from '../../supabase/lib/supabase'
import type { Database, Json } from '../../supabase/types/database.types'
import type { CrmUserProfile } from '../types/user'

type EmployeeTimelineEvent = Database['public']['Tables']['employee_timeline_events']['Row']
type EmployeeTimelineEventInsert = Database['public']['Tables']['employee_timeline_events']['Insert']

export type EmployeeTimelineEventType =
  | 'employee_created'
  | 'employee_joined'
  | 'status_change'
  | 'attendance_checkin'
  | 'attendance_checkout'
  | 'attendance_absent'
  | 'attendance_on_leave'
  | 'leave_request'
  | 'leave_approved'
  | 'leave_rejected'
  | 'leave_cancelled'
  | 'kpi_created'
  | 'kpi_updated'
  | 'kpi_completed'
  | 'appraisal_created'
  | 'appraisal_completed'
  | 'document_uploaded'
  | 'document_expired'
  | 'document_renewed'
  | 'profile_updated'
  | 'onboarding_completed'
  | 'offboarding_initiated'
  | 'offboarding_completed'
  | 'assignment'
  | 'note'
  | 'task_assigned'
  | 'task_completed'

export interface CreateEmployeeTimelineEventData {
  employee_id: string
  event_type: EmployeeTimelineEventType
  event_subtype?: string
  title: string
  description?: string
  notes?: string
  metadata?: Json
  outcome?: string
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  is_private?: boolean
  duration?: number
  event_date?: string
}

export interface EmployeeTimelineEventWithCreator extends EmployeeTimelineEvent {
  creator?: {
    id: string
    name: string
    email: string
  } | null
}

class EmployeeTimelineService {
  constructor(private user: CrmUserProfile | null) { }

  /**
   * Get all timeline events for an employee
   */
  async getEmployeeTimelineEvents(employeeId: string): Promise<EmployeeTimelineEventWithCreator[]> {
    try {
      // Check permissions
      if (!this.user) {
        throw new Error('User not authenticated')
      }

      if (this.user.role === 'agent' && this.user.id !== employeeId) {
        throw new Error('You do not have permission to view this employee timeline')
      }

      // Get user's organization
      let organizationId = this.user.organization_id || this.user.id
      if (this.user.role === 'agent' && this.user.organization_id) {
        organizationId = this.user.organization_id
      }

      // Get timeline events with creator information
      const { data: events, error } = await supabase
        .from('employee_timeline_events')
        .select(`
          *,
          creator:users!employee_timeline_events_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .eq('employee_id', employeeId)
        .order('event_date', { ascending: false })

      if (error) {
        console.error('Error fetching employee timeline events:', error)
        throw new Error(`Failed to fetch timeline events: ${error.message}`)
      }

      return (events as EmployeeTimelineEventWithCreator[]) || []
    } catch (error) {
      console.error('Error in getEmployeeTimelineEvents:', error)
      throw error
    }
  }

  /**
   * Create a new timeline event
   */
  async createTimelineEvent(eventData: CreateEmployeeTimelineEventData): Promise<string> {
    try {
      if (!this.user) {
        throw new Error('User not authenticated')
      }

      // Get user's organization
      let organizationId = this.user.organization_id || this.user.id

      // If viewing employee profile, get their organization
      if (this.user.role === 'agent' && this.user.organization_id) {
        organizationId = this.user.organization_id
      } else {
        // Get employee's organization
        const { data: employee } = await supabase
          .from('users')
          .select('organization_id')
          .eq('id', eventData.employee_id)
          .single()

        if (employee?.organization_id) {
          organizationId = employee.organization_id
        }
      }

      // Create the timeline event
      const timelineEventData: EmployeeTimelineEventInsert = {
        employee_id: eventData.employee_id,
        event_type: eventData.event_type,
        event_subtype: eventData.event_subtype || null,
        title: eventData.title,
        description: eventData.description || null,
        notes: eventData.notes || null,
        metadata: eventData.metadata || {},
        outcome: eventData.outcome || null,
        priority: eventData.priority || 'normal',
        is_private: eventData.is_private || false,
        duration: eventData.duration || null,
        event_date: eventData.event_date || new Date().toISOString(),
        created_by: this.user.id,
        organization_id: organizationId
      }

      const { data, error } = await supabase
        .from('employee_timeline_events')
        .insert(timelineEventData)
        .select('id')
        .single()

      if (error) {
        console.error('Error creating employee timeline event:', error)
        throw new Error(`Failed to create timeline event: ${error.message}`)
      }

      if (!data) {
        throw new Error('Failed to create timeline event: No data returned')
      }

      return data.id
    } catch (error) {
      console.error('Error in createTimelineEvent:', error)
      throw error
    }
  }
}

export default EmployeeTimelineService


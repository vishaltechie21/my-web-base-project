import type { Database } from '../../../supabase/types/database.types'

export type UnitReleaseRequestRow = Database['public']['Tables']['unit_release_requests']['Row']

export interface UnitReleaseRequestWithRelations extends UnitReleaseRequestRow {
  plot?: {
    id: string
    plot_number: string
    status: Database['public']['Enums']['plot_status']
    project_id: string | null
    block_id: string | null
    hold_by: string | null
    hold_valid_till: string | null
    projects?: {
      id: string
      name: string
    } | null
    blocks?: {
      id: string
      name: string
    } | null
  } | null
  lead?: {
    id: string
    full_name: string | null
    deal_stage: string | null
    assigned_to: string | null
  } | null
  new_lead?: {
    id: string
    full_name: string | null
  } | null
  requested_by_user?: {
    id: string
    name: string
    email: string
    reporting_manager_id: string | null
    parent_id: string | null
    role: Database['public']['Enums']['crm_role']
  } | null
  decided_by_user?: {
    id: string
    name: string
    email: string
  } | null
}

export interface CreateUnitReleaseRequestPayload {
  leadId: string
  plotId: string
  reason: string
  newLeadId?: string
  organizationId: string
  requestedBy: string
  holdSnapshot?: {
    holdBy?: string | null
    holdValidTill?: string | null
    status?: string | null
  }
}

export interface DecideUnitReleaseRequestPayload {
  requestId: string
  action: 'approve' | 'reject'
  decisionNotes?: string
  targetLeadId?: string
}

export interface LeadUnitSummary {
  id: string
  plotNumber: string
  status: Database['public']['Enums']['plot_status']
  holdBy: string | null
  holdValidTill: string | null
  projectName: string | null
  blockName: string | null
}


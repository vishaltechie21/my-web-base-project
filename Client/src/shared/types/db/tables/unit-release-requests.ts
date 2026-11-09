import type { UnitReleaseRequestStatus } from '@shared/types/db/enums'

export type UnitReleaseRequestRow = {
  created_at: string
  decided_at: string | null
  decided_by: string | null
  decision_notes: string | null
  hold_by_snapshot: string | null
  hold_status_snapshot: string | null
  hold_valid_till_snapshot: string | null
  id: string
  lead_id: string
  new_lead_id: string | null
  organization_id: string
  plot_id: string
  reason: string
  requested_at: string
  requested_by: string
  status: UnitReleaseRequestStatus
  updated_at: string
}

export type UnitReleaseRequestInsert = {
  created_at?: string
  decided_at?: string | null
  decided_by?: string | null
  decision_notes?: string | null
  hold_by_snapshot?: string | null
  hold_status_snapshot?: string | null
  hold_valid_till_snapshot?: string | null
  id?: string
  lead_id: string
  new_lead_id?: string | null
  organization_id: string
  plot_id: string
  reason: string
  requested_at?: string
  requested_by: string
  status?: UnitReleaseRequestStatus
  updated_at?: string
}

export type UnitReleaseRequestUpdate = {
  created_at?: string
  decided_at?: string | null
  decided_by?: string | null
  decision_notes?: string | null
  hold_by_snapshot?: string | null
  hold_status_snapshot?: string | null
  hold_valid_till_snapshot?: string | null
  id?: string
  lead_id?: string
  new_lead_id?: string | null
  organization_id?: string
  plot_id?: string
  reason?: string
  requested_at?: string
  requested_by?: string
  status?: UnitReleaseRequestStatus
  updated_at?: string
}

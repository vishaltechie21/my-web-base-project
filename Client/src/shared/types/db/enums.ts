/** Enums referenced by the slim `Database` client schema (frontend usage only). */
export type CrmLeadPriority = 'Normal' | 'High' | 'Urgent'

export type CrmRole =
  | 'administrator'
  | 'super_admin'
  | 'sub_admin'
  | 'user'
  | 'organization'
  | 'manager'
  | 'agent'
  | 'hr'
  | 'other'
  | 'channel_partner'
  | 'independent_agent'

export type CrmUserStatus = 'active' | 'inactive' | 'suspended'

export type EmploymentStatus = 'active' | 'on_leave' | 'terminated' | 'resigned'

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern'

export type OnboardingStatus = 'pending' | 'in_progress' | 'completed' | 'rejected'

export type PlotStatus =
  | 'available'
  | 'sold'
  | 'hold'
  | 'strong_hold'
  | 'registry'
  | 'resell'

export type UnitReleaseRequestStatus = 'requested' | 'approved' | 'rejected' | 'cancelled'

export type PublicSchemaEnums = {
  crm_lead_priority: CrmLeadPriority
  crm_role: CrmRole
  crm_user_status: CrmUserStatus
  employment_status: EmploymentStatus
  employment_type: EmploymentType
  onboarding_status: OnboardingStatus
  plot_status: PlotStatus
  unit_release_request_status: UnitReleaseRequestStatus
}

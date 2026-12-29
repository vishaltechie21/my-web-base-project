import type { HrmsAssetConfig } from '@hrms/assets/types'

export interface PortalGeneralBranding {
  portal_name: string
  welcome_message: string
  primary_color: string
  secondary_color: string
  logo_url: string
  support_email: string
}

export type EssModuleKey =
  | 'attendance'
  | 'leaves'
  | 'payslips'
  | 'documents'
  | 'helpdesk'
  | 'directory'
  | 'policies'
  | 'requests'
  | 'resignation'
  | 'loans'
  | 'tasks'
  | 'appraisal'
  | 'assets'
  | 'team'
  | 'approvals'

export interface PortalModulesAccess {
  attendance: boolean
  leaves: boolean
  payslips: boolean
  documents: boolean
  helpdesk: boolean
  directory: boolean
  policies?: boolean
  requests?: boolean
  resignation?: boolean
  loans?: boolean
  tasks?: boolean
  appraisal?: boolean
  assets?: boolean
  team?: boolean
  approvals?: boolean
  role_matrix: Record<string, string[]>
}

export interface PortalProfileWorkflows {
  direct_edit_fields: string[]
  approval_required_fields: string[]
  approval_chain: string[]
}

export interface PortalAnnouncementsPolicies {
  allow_department_targeting: boolean
  require_policy_acknowledgement: boolean
  pinned_announcements_limit: number
}

export type PortalAnnouncementsPoliciesConfig = PortalAnnouncementsPolicies

export interface PolicyDocument {
  id: string
  title: string
  description?: string
  summary?: string
  category: string
  department?: string
  file_url: string
  file_name?: string
  file_size?: number
  version: string
  is_mandatory?: boolean
  mandatory?: boolean
  published_at?: string
  effective_date?: string
  acknowledged?: boolean
  acknowledged_at?: string | null
  acknowledgement_count?: number
  created_at?: string
}

export interface PortalHelpdeskNotifications {
  categories: string[]
  sla_hours: Record<'low' | 'medium' | 'high' | 'urgent', number>
  default_assignee_role: string
  email_notifications: boolean
  in_app_notifications: boolean
  allow_anonymous_grievance?: boolean
  grievance_sla_hours?: Record<'received' | 'investigation' | 'resolution' | 'satisfied', number>
}

export interface PortalDashboardWidgets {
  show_birthdays: boolean
  show_anniversaries: boolean
  show_new_joiners: boolean
  show_who_is_on_leave: boolean
  show_quick_links: boolean
  show_holidays: boolean
  show_latest_payslip?: boolean
}

export interface PortalDpdpConfig {
  enabled: boolean
  notice_version: string
  notice_text: string
}

export interface PortalPunchGeofence {
  enabled: boolean
  site_name: string
  latitude: number | null
  longitude: number | null
  radius_meters: number
  max_accuracy_meters: number
  outside_policy: 'BLOCK' | 'ALLOW_WITH_REASON' | 'WARN'
}

export interface PortalSecurityPolicy {
  pw_min_length: number
  pw_min_classes: number
}

export interface PortalSettingsMap {
  general_branding: PortalGeneralBranding
  modules_access: PortalModulesAccess
  profile_workflows: PortalProfileWorkflows
  announcements_policies: PortalAnnouncementsPolicies
  helpdesk_notifications: PortalHelpdeskNotifications
  dashboard_widgets: PortalDashboardWidgets
  dpdp_config?: PortalDpdpConfig
  punch_geofence?: PortalPunchGeofence
  security_policy?: PortalSecurityPolicy
  asset_config?: HrmsAssetConfig
}

export interface PortalAuditLogEntry {
  id: string
  key: string
  previous_value: unknown
  new_value: unknown
  created_at: string
  changed_by: string
  changed_by_name: string
}

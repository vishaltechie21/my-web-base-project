export interface PortalGeneralBranding {
  portal_name: string
  welcome_message: string
  primary_color: string
  secondary_color: string
  logo_url: string
  support_email: string
}

export interface PortalModulesAccess {
  attendance: boolean
  leaves: boolean
  payslips: boolean // Kept as false / hidden placeholder as per rules
  documents: boolean
  helpdesk: boolean
  directory: boolean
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
  file_size?: number
  version: string
  is_mandatory?: boolean
  mandatory?: boolean
  published_at?: string
  effective_date?: string
  acknowledged?: boolean
  acknowledged_at?: string
}

export interface PortalHelpdeskNotifications {
  categories: string[]
  sla_hours: Record<'low' | 'medium' | 'high' | 'urgent', number>
  default_assignee_role: string
  email_notifications: boolean
  in_app_notifications: boolean
}

export interface PortalDashboardWidgets {
  show_birthdays: boolean
  show_anniversaries: boolean
  show_new_joiners: boolean
  show_who_is_on_leave: boolean
  show_quick_links: boolean
  show_holidays: boolean
}

export interface PortalSettingsMap {
  general_branding: PortalGeneralBranding
  modules_access: PortalModulesAccess
  profile_workflows: PortalProfileWorkflows
  announcements_policies: PortalAnnouncementsPolicies
  helpdesk_notifications: PortalHelpdeskNotifications
  dashboard_widgets: PortalDashboardWidgets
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

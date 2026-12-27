import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import {
  CORE_PERMISSIONS,
  HOSPITAL_PERMISSIONS,
  HRMS_PERMISSIONS,
  isPermissionAvailableForFeatures,
  stripPermissionsForFeatures,
} from '@shared/utils/permissions'

export type PermissionTab = 'crm' | 'hrms' | 'hospital'

export interface PermissionGroup {
  title: string
  icon: string
  permissions: OrganizationPermission[]
}

/** Granted with "Select all" but not listed: they come with the owner role. */
const UNLISTED: OrganizationPermission[] = ['add_managers', 'add_agents']

const CRM_GROUPS: PermissionGroup[] = [
  { title: 'Leads', icon: 'fas fa-user-tag', permissions: ['access_leads', 'access_leads_readonly', 'access_lead_profile', 'export_leads'] },
  { title: 'Tasks', icon: 'fas fa-list-check', permissions: ['access_open_tasks', 'access_closed_tasks', 'access_task_performance', 'export_tasks'] },
  { title: 'Calls', icon: 'fas fa-phone', permissions: ['access_call_history', 'access_caller_desk', 'access_live_calls', 'export_calls'] },
  { title: 'Deals', icon: 'fas fa-handshake', permissions: ['export_deals'] },
]

const HRMS_GROUPS: Array<PermissionGroup & { feature: CRMFeature }> = [
  {
    feature: 'hrms_employees',
    title: 'Employees',
    icon: 'fas fa-id-card',
    permissions: [
      'create_employees',
      'view_employees',
      'edit_employees',
      'delete_employees',
      'edit_profile',
      'status_change',
      'reporting_manager',
      'working_shift',
      'working_days',
      'change_team_password',
    ],
  },
  {
    feature: 'hrms_attendance',
    title: 'Attendance and schedule',
    icon: 'fas fa-calendar-check',
    permissions: ['manage_attendance', 'manage_manual_attendance', 'configure_biometric', 'view_previous_month_attendance'],
  },
  { feature: 'hrms_leaves', title: 'Leaves', icon: 'fas fa-calendar-times', permissions: ['approve_leaves', 'receive_leave'] },
  { feature: 'hrms_documents', title: 'Documents', icon: 'fas fa-folder-open', permissions: ['manage_documents', 'delete_document_btn'] },
  { feature: 'hrms_departments', title: 'Departments', icon: 'fas fa-sitemap', permissions: ['manage_departments', 'create_department_btn'] },
  {
    feature: 'hrms_payroll',
    title: 'Payroll',
    icon: 'fas fa-calculator',
    permissions: [
      'manage_payroll_management',
      'configure_payroll',
      'view_payroll',
      'generate_payroll',
      'approve_payroll_org',
      'approve_payroll_admin',
    ],
  },
  { feature: 'hrms_performance', title: 'Performance', icon: 'fas fa-chart-line', permissions: ['manage_performance'] },
  { feature: 'hrms_tasks', title: 'Tasks', icon: 'fas fa-list-check', permissions: ['manage_hr_tasks'] },
  { feature: 'hrms_recruitment', title: 'Recruitment', icon: 'fas fa-user-tie', permissions: ['recruitment'] },
  { feature: 'hrms_onboarding', title: 'Onboarding and exit', icon: 'fas fa-user-plus', permissions: ['manage_onboarding', 'manage_offboarding'] },
]

export interface PermissionTabContent {
  key: PermissionTab
  label: string
  icon: string
  groups: PermissionGroup[]
  /** Everything "Select all" grants on this tab. */
  all: OrganizationPermission[]
}

/**
 * The permission tabs an organization with these modules can use.
 * A new organization is only asked about its team; `withCrmPages` adds the page
 * permissions that can be changed on an existing one.
 */
export function permissionTabs(
  features: CRMFeature[],
  hospitalOnly: boolean,
  { withCrmPages = false }: { withCrmPages?: boolean } = {}
): PermissionTabContent[] {
  const tabs: PermissionTabContent[] = []
  if (!hospitalOnly) {
    const team: PermissionGroup = {
      title: 'Team',
      icon: 'fas fa-users',
      permissions: CORE_PERMISSIONS.filter((item) => !UNLISTED.includes(item)),
    }
    // A permission of a module the plan leaves out could never be kept.
    const groups = [team, ...(withCrmPages ? CRM_GROUPS : [])].filter((group) =>
      group.permissions.every((item) => isPermissionAvailableForFeatures(item, features))
    )
    if (groups.length > 0) {
      const team = groups.some((group) => group.title === 'Team') ? UNLISTED : []
      tabs.push({
        key: 'crm',
        label: 'CRM',
        icon: 'fas fa-users',
        all: [...team, ...groups.flatMap((group) => group.permissions)],
        groups,
      })
    }
    const hrms = HRMS_GROUPS.filter((group) => features.includes(group.feature))
    if (hrms.length > 0) {
      tabs.push({
        key: 'hrms',
        label: 'HRMS',
        icon: 'fas fa-user-tie',
        all: stripPermissionsForFeatures(HRMS_PERMISSIONS, features),
        groups: hrms,
      })
    }
  }
  if (features.includes('hospital')) {
    tabs.push({
      key: 'hospital',
      label: 'Hospital',
      icon: 'fas fa-house-medical',
      all: HOSPITAL_PERMISSIONS,
      groups: [{ title: 'Hospital', icon: 'fas fa-house-medical', permissions: HOSPITAL_PERMISSIONS }],
    })
  }
  return tabs
}

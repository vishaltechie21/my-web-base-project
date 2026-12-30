import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import {
  CORE_PERMISSIONS,
  FACTORY_PERMISSIONS,
  HOSPITAL_PERMISSIONS,
  HRMS_PERMISSIONS,
  isPermissionAvailableForFeatures,
  stripPermissionsForFeatures,
} from '@shared/utils/permissions'

export type PermissionTab = 'crm' | 'hrms' | 'hospital' | 'factory'

export interface PermissionGroup {
  title: string
  icon: string
  permissions: OrganizationPermission[]
}

/** Granted with "Select all" but not listed: they come with the owner role. */
const UNLISTED: OrganizationPermission[] = ['add_managers', 'add_agents']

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
 * The permission tabs a new organization with these modules is asked about.
 * Everything else is changed on its Access page.
 */
export function permissionTabs(features: CRMFeature[], hospitalOnly: boolean): PermissionTabContent[] {
  const tabs: PermissionTabContent[] = []
  if (!hospitalOnly) {
    const team: PermissionGroup = {
      title: 'Team',
      icon: 'fas fa-users',
      permissions: CORE_PERMISSIONS.filter((item) => !UNLISTED.includes(item)),
    }
    // A permission of a module the plan leaves out could never be kept.
    if (team.permissions.every((item) => isPermissionAvailableForFeatures(item, features))) {
      tabs.push({
        key: 'crm',
        label: 'CRM',
        icon: 'fas fa-users',
        all: [...UNLISTED, ...team.permissions],
        groups: [team],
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
  if (features.includes('factory')) {
    tabs.push({
      key: 'factory',
      label: 'Factory',
      icon: 'fas fa-industry',
      all: FACTORY_PERMISSIONS,
      groups: [{ title: 'Factory', icon: 'fas fa-industry', permissions: FACTORY_PERMISSIONS }],
    })
  }
  return tabs
}

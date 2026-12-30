import type { CRMFeature } from '@shared/types/user'

/** Sidebar-aligned display names for feature/module checkboxes. */
export const FEATURE_DISPLAY_NAMES: Partial<Record<CRMFeature, string>> = {
  leads: 'Leads',
  deals: 'Deals Management',
  calling: 'Call Management',
  tasks: 'Task Management',
  integrations: 'Platform Integrations',
  analytics: 'Analytics',
  team_management: 'Team Management',
  assignment_rules: 'Assignment Rules',
  units: 'Inventory',
  support_tickets: 'Support Tickets',
  live_messages: 'Live Messages',
  organizations_management: 'Organizations',
  hrms: 'HRMS',
  personal_hrms: 'Personal HRMS',
  hrms_employees: 'Employees',
  hrms_attendance: 'Attendance',
  hrms_leaves: 'Leaves',
  hrms_performance: 'Performance',
  hrms_appraisal: 'Appraisal Center',
  hrms_documents: 'Documents',
  hrms_tasks: 'Task Management',
  hrms_recruitment: 'Recruitment',
  hrms_onboarding: 'Boarding',
  hrms_departments: 'Department',
  hrms_payroll: 'Payroll Management',
  hospital: 'Hospital Management',
  factory: 'Factory Management',
}

export function getFeatureDisplayName(feature: CRMFeature): string {
  return (
    FEATURE_DISPLAY_NAMES[feature] ??
    feature.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  )
}

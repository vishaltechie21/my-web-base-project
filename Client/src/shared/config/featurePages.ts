import type { CRMFeature, OrganizationPermission } from '@shared/types/user'

export interface PageCheckbox {
  id: string
  label: string
  icon: string
  checked: (permissions: OrganizationPermission[]) => boolean
  toggle: (permissions: OrganizationPermission[], checked: boolean) => OrganizationPermission[]
  disabled?: (permissions: OrganizationPermission[]) => boolean
}

const addPerm = (perms: OrganizationPermission[], perm: OrganizationPermission) =>
  Array.from(new Set([...perms, perm]))

const removePerm = (perms: OrganizationPermission[], perm: OrganizationPermission) =>
  perms.filter((p) => p !== perm)

export const FEATURE_PAGES: Partial<Record<CRMFeature, PageCheckbox[]>> = {
  leads: [
    {
      id: 'view_leads_page',
      label: 'View Leads',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('access_leads'),
      toggle: (perms, checked) => {
        if (checked) {
          return addPerm(perms, 'access_leads')
        }
        return perms.filter((p) => p !== 'access_leads' && p !== 'access_leads_readonly')
      },
    },
    {
      id: 'assign_lead',
      label: 'Assign Lead',
      icon: 'fas fa-user-tag',
      checked: (perms) => perms.includes('assign_lead'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'assign_lead') : removePerm(perms, 'assign_lead'),
    },
    {
      id: 'create_lead_page',
      label: 'Create Lead',
      icon: 'fas fa-plus-circle',
      checked: (perms) => perms.includes('access_leads') && !perms.includes('access_leads_readonly'),
      toggle: (perms, checked) => {
        if (checked) {
          return addPerm(perms, 'access_leads').filter((p) => p !== 'access_leads_readonly')
        }
        if (perms.includes('access_leads')) {
          return addPerm(perms, 'access_leads_readonly')
        }
        return perms
      },
    },
    {
      id: 'import_leads_page',
      label: 'Import Leads',
      icon: 'fas fa-file-import',
      checked: (perms) => perms.includes('export_leads'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'export_leads') : removePerm(perms, 'export_leads'),
    },
    {
      id: 'available_for_calls',
      label: 'Available for calls',
      icon: 'fas fa-phone-volume',
      checked: (perms) => perms.includes('available_for_calls'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'available_for_calls') : removePerm(perms, 'available_for_calls'),
    },
    {
      id: 'edit_lead_status',
      label: 'Edit lead status',
      icon: 'fas fa-toggle-on',
      checked: (perms) => perms.includes('edit_lead_status'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'edit_lead_status') : removePerm(perms, 'edit_lead_status'),
    },
    {
      id: 'delete_lead_btn',
      label: 'Delete lead button',
      icon: 'fas fa-trash-alt',
      checked: (perms) => perms.includes('delete_lead_btn'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'delete_lead_btn') : removePerm(perms, 'delete_lead_btn'),
    },
  ],
  deals: [
    {
      id: 'view_deals_page',
      label: 'View Deals',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('access_deals'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_deals') : removePerm(perms, 'access_deals'),
    },
    {
      id: 'won_deals_page',
      label: 'Won Deals',
      icon: 'fas fa-trophy',
      checked: (perms) => perms.includes('access_won_deals'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_won_deals') : removePerm(perms, 'access_won_deals'),
    },
    {
      id: 'lost_deals_page',
      label: 'Lost Deals',
      icon: 'fas fa-times-circle',
      checked: (perms) => perms.includes('access_lost_deals'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_lost_deals') : removePerm(perms, 'access_lost_deals'),
    },
    {
      id: 'reopen_requests_page',
      label: 'Reopen Requests',
      icon: 'fas fa-folder-open',
      checked: (perms) => perms.includes('access_reopen_requests'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_reopen_requests') : removePerm(perms, 'access_reopen_requests'),
    },
    {
      id: 'edit_deal_stages',
      label: 'Edit deal stages',
      icon: 'fas fa-tasks',
      checked: (perms) => perms.includes('edit_deal_stages'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'edit_deal_stages') : removePerm(perms, 'edit_deal_stages'),
    },
  ],
  calling: [
    {
      id: 'call_history_page',
      label: 'Call History',
      icon: 'fas fa-history',
      checked: (perms) => perms.includes('access_call_history'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_call_history') : removePerm(perms, 'access_call_history'),
    },
    {
      id: 'live_calls_page',
      label: 'Live Calls',
      icon: 'fas fa-phone-volume',
      checked: (perms) => perms.includes('access_live_calls'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_live_calls') : removePerm(perms, 'access_live_calls'),
    },
  ],
  tasks: [
    {
      id: 'open_tasks_page',
      label: 'Open Tasks',
      icon: 'fas fa-list-check',
      checked: (perms) => perms.includes('access_open_tasks'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_open_tasks') : removePerm(perms, 'access_open_tasks'),
    },
    {
      id: 'closed_tasks_page',
      label: 'Closed Tasks',
      icon: 'fas fa-check-square',
      checked: (perms) => perms.includes('access_closed_tasks'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_closed_tasks') : removePerm(perms, 'access_closed_tasks'),
    },
    {
      id: 'task_performance_page',
      label: 'Task Performance',
      icon: 'fas fa-chart-line',
      checked: (perms) => perms.includes('access_task_performance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_task_performance') : removePerm(perms, 'access_task_performance'),
    },
  ],
  assignment_rules: [
    {
      id: 'rules_page',
      label: 'Rules',
      icon: 'fas fa-gavel',
      checked: (perms) => perms.includes('manage_assignment_rules'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_assignment_rules') : removePerm(perms, 'manage_assignment_rules'),
    },
  ],
  team_management: [
    {
      id: 'team_members_page',
      label: 'Team Members',
      icon: 'fas fa-users-cog',
      checked: (perms) => perms.includes('module_access_team'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'module_access_team') : removePerm(perms, 'module_access_team'),
    },
  ],
  units: [
    {
      id: 'projects_inventory_page',
      label: 'Projects / Inventory',
      icon: 'fas fa-warehouse',
      checked: (perms) => perms.includes('module_access_inventory'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'module_access_inventory') : removePerm(perms, 'module_access_inventory'),
    },
    {
      id: 'overdue_price_units_page',
      label: 'Overdue Price Units',
      icon: 'fas fa-clock',
      checked: (perms) => perms.includes('can_see_overdue_price'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'can_see_overdue_price') : removePerm(perms, 'can_see_overdue_price'),
    },
    {
      id: 'view_own_held_units',
      label: 'View own hold',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_own_held_units'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'view_own_held_units') : removePerm(perms, 'view_own_held_units'),
    },
    {
      id: 'view_own_strong_held_units',
      label: 'View own strong hold',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_own_strong_held_units'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'view_own_strong_held_units')
          : removePerm(perms, 'view_own_strong_held_units'),
    },
    {
      id: 'view_own_booked_units',
      label: 'View own booked',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_own_booked_units'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'view_own_booked_units') : removePerm(perms, 'view_own_booked_units'),
    },
    {
      id: 'change_unit_status_via_deal_stages',
      label: 'Change status via deal stages',
      icon: 'fas fa-sync-alt',
      checked: (perms) => perms.includes('change_unit_status_via_deal_stages'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'change_unit_status_via_deal_stages')
          : removePerm(perms, 'change_unit_status_via_deal_stages'),
    },
    {
      id: 'access_all_org_agents_booked_by',
      label: 'Show all assign users in Units & Projects',
      icon: 'fas fa-users',
      checked: (perms) => perms.includes('access_all_org_agents_booked_by'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'access_all_org_agents_booked_by')
          : removePerm(perms, 'access_all_org_agents_booked_by'),
    },
    {
      id: 'units_grid_view',
      label: 'Full page (grid layout) access',
      icon: 'fas fa-th-large',
      checked: (perms) => perms.includes('access_units_grid_view'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'access_units_grid_view')
          : perms.filter(
              (p) => p !== 'access_units_grid_view' && p !== 'can_add_projects' && p !== 'can_edit_projects'
            ),
    },
    {
      id: 'can_add_projects',
      label: 'Add Project Button',
      icon: 'fas fa-plus',
      checked: (perms) => perms.includes('can_add_projects') && perms.includes('access_units_grid_view'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'can_add_projects') : removePerm(perms, 'can_add_projects'),
      disabled: (perms) => !perms.includes('access_units_grid_view'),
    },
    {
      id: 'can_edit_projects',
      label: 'Edit Project Button',
      icon: 'fas fa-edit',
      checked: (perms) => perms.includes('can_edit_projects') && perms.includes('access_units_grid_view'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'can_edit_projects') : removePerm(perms, 'can_edit_projects'),
      disabled: (perms) => !perms.includes('access_units_grid_view'),
    },
  ],
  hrms_employees: [
    {
      id: 'employee_profiles_page',
      label: 'Employees',
      icon: 'fas fa-id-card',
      checked: (perms) => perms.includes('view_employees'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'view_employees') : removePerm(perms, 'view_employees'),
    },
    {
      id: 'create_employee_page',
      label: 'Create Employee',
      icon: 'fas fa-user-plus',
      checked: (perms) => perms.includes('create_employees'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'create_employees') : removePerm(perms, 'create_employees'),
    },
    {
      id: 'edit_employees',
      label: 'Edit Employee',
      icon: 'fas fa-user-edit',
      checked: (perms) => perms.includes('edit_employees'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'edit_employees') : removePerm(perms, 'edit_employees'),
    },
    {
      id: 'delete_employees',
      label: 'Delete Employee',
      icon: 'fas fa-user-minus',
      checked: (perms) => perms.includes('delete_employees'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'delete_employees') : removePerm(perms, 'delete_employees'),
    },
    {
      id: 'edit_profile',
      label: 'Edit Profile',
      icon: 'fas fa-id-badge',
      checked: (perms) => perms.includes('edit_profile'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'edit_profile') : removePerm(perms, 'edit_profile'),
    },
    {
      id: 'status_change',
      label: 'Status Change',
      icon: 'fas fa-toggle-on',
      checked: (perms) => perms.includes('status_change'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'status_change') : removePerm(perms, 'status_change'),
    },
    {
      id: 'reporting_manager',
      label: 'Reporting Manager',
      icon: 'fas fa-sitemap',
      checked: (perms) => perms.includes('reporting_manager'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'reporting_manager') : removePerm(perms, 'reporting_manager'),
    },
    {
      id: 'change_team_password',
      label: 'Change Team Password',
      icon: 'fas fa-key',
      checked: (perms) => perms.includes('change_team_password'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'change_team_password') : removePerm(perms, 'change_team_password'),
    },
  ],
  hrms_attendance: [
    {
      id: 'attendance_records_page',
      label: 'Attendance Records',
      icon: 'fas fa-list-ul',
      checked: (perms) => perms.includes('manage_attendance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_attendance') : removePerm(perms, 'manage_attendance'),
    },
    {
      id: 'manual_attendance_page',
      label: 'Manual Attendance',
      icon: 'fas fa-edit',
      checked: (perms) => perms.includes('manage_manual_attendance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_manual_attendance') : removePerm(perms, 'manage_manual_attendance'),
    },
    {
      id: 'working_schedules_page',
      label: 'Working Schedules',
      icon: 'fas fa-briefcase',
      checked: (perms) => perms.includes('working_shift') || perms.includes('working_days'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(addPerm(perms, 'working_shift'), 'working_days')
          : perms.filter((p) => p !== 'working_shift' && p !== 'working_days'),
    },
    {
      id: 'configure_biometric',
      label: 'Biometric Configuration',
      icon: 'fas fa-fingerprint',
      checked: (perms) => perms.includes('configure_biometric'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'configure_biometric') : removePerm(perms, 'configure_biometric'),
    },
    {
      id: 'view_previous_month_attendance',
      label: 'Previous Month Attendance',
      icon: 'fas fa-calendar-alt',
      checked: (perms) => perms.includes('view_previous_month_attendance'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'view_previous_month_attendance')
          : removePerm(perms, 'view_previous_month_attendance'),
    },
  ],
  hrms_leaves: [
    {
      id: 'my_leaves_page',
      label: 'My Leaves',
      icon: 'fas fa-calendar-minus',
      checked: (perms) => perms.includes('approve_leaves') || perms.includes('receive_leave'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'receive_leave') : removePerm(perms, 'receive_leave'),
    },
    {
      id: 'team_leaves_page',
      label: 'Team Leaves',
      icon: 'fas fa-users',
      checked: (perms) => perms.includes('approve_leaves'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'approve_leaves') : removePerm(perms, 'approve_leaves'),
    },
    {
      id: 'accept_leave_request',
      label: 'Approve / Reject Leave',
      icon: 'fas fa-check-double',
      checked: (perms) => perms.includes('accept_leave_request'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'accept_leave_request') : removePerm(perms, 'accept_leave_request'),
    },
  ],
  hrms_performance: [
    {
      id: 'my_performance_page',
      label: 'My Performance',
      icon: 'fas fa-chart-line',
      checked: (perms) => perms.includes('manage_performance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_performance') : removePerm(perms, 'manage_performance'),
    },
    {
      id: 'team_performance_page',
      label: 'Team Performance',
      icon: 'fas fa-users-cog',
      checked: (perms) => perms.includes('manage_performance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_performance') : removePerm(perms, 'manage_performance'),
    },
  ],
  hrms_appraisal: [
    {
      id: 'appraisal_page',
      label: 'Appraisal Center',
      icon: 'fas fa-award',
      checked: (perms) => perms.includes('manage_performance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_performance') : removePerm(perms, 'manage_performance'),
    },
  ],
  hrms_documents: [
    {
      id: 'my_documents_page',
      label: 'My Documents',
      icon: 'fas fa-file',
      checked: (perms) => perms.includes('manage_documents'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_documents') : removePerm(perms, 'manage_documents'),
    },
    {
      id: 'team_documents_page',
      label: 'Team Documents',
      icon: 'fas fa-folder-open',
      checked: (perms) => perms.includes('manage_documents'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_documents') : removePerm(perms, 'manage_documents'),
    },
    {
      id: 'manage_documents_page',
      label: 'Manage Documents',
      icon: 'fas fa-folder-plus',
      checked: (perms) => perms.includes('manage_documents'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_documents') : removePerm(perms, 'manage_documents'),
    },
    {
      id: 'delete_document_btn',
      label: 'Delete Document Button',
      icon: 'fas fa-trash-alt',
      checked: (perms) => perms.includes('delete_document_btn'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'delete_document_btn') : removePerm(perms, 'delete_document_btn'),
    },
  ],
  hrms_tasks: [
    {
      id: 'tasks_page',
      label: 'Task Management',
      icon: 'fas fa-list-check',
      checked: (perms) => perms.includes('manage_hr_tasks'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_hr_tasks') : removePerm(perms, 'manage_hr_tasks'),
    },
    {
      id: 'create_hr_tasks',
      label: 'Create Task Button',
      icon: 'fas fa-plus',
      checked: (perms) => perms.includes('create_hr_tasks'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'create_hr_tasks') : removePerm(perms, 'create_hr_tasks'),
    },
  ],
  hrms_recruitment: [
    {
      id: 'recruitment_dashboard',
      label: 'Recruitment Dashboard',
      icon: 'fas fa-chart-pie',
      checked: (perms) => perms.includes('recruitment'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'recruitment') : removePerm(perms, 'recruitment'),
    },
    {
      id: 'create_application',
      label: 'Create Application',
      icon: 'fas fa-file-signature',
      checked: (perms) => perms.includes('recruitment'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'recruitment') : removePerm(perms, 'recruitment'),
    },
    {
      id: 'hiring_page',
      label: 'Hiring',
      icon: 'fas fa-user-check',
      checked: (perms) => perms.includes('recruitment'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'recruitment') : removePerm(perms, 'recruitment'),
    },
  ],
  hrms_onboarding: [
    {
      id: 'onboarding_page',
      label: 'Onboarding',
      icon: 'fas fa-user-plus',
      checked: (perms) => perms.includes('manage_onboarding'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_onboarding') : removePerm(perms, 'manage_onboarding'),
    },
    {
      id: 'offboarding_page',
      label: 'Offboarding',
      icon: 'fas fa-user-minus',
      checked: (perms) => perms.includes('manage_offboarding'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_offboarding') : removePerm(perms, 'manage_offboarding'),
    },
    {
      id: 'onboarding_checklists',
      label: 'Onboarding Checklists',
      icon: 'fas fa-clipboard-list',
      checked: (perms) => perms.includes('manage_onboarding'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_onboarding') : removePerm(perms, 'manage_onboarding'),
    },
    {
      id: 'offboarding_checklists',
      label: 'Offboarding Checklists',
      icon: 'fas fa-clipboard-check',
      checked: (perms) => perms.includes('manage_offboarding'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_offboarding') : removePerm(perms, 'manage_offboarding'),
    },
  ],
  hrms_departments: [
    {
      id: 'departments_page',
      label: 'Department Management',
      icon: 'fas fa-sitemap',
      checked: (perms) => perms.includes('manage_departments'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_departments') : removePerm(perms, 'manage_departments'),
    },
    {
      id: 'create_department_btn',
      label: 'Create Department Button',
      icon: 'fas fa-plus',
      checked: (perms) => perms.includes('create_department_btn'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'create_department_btn') : removePerm(perms, 'create_department_btn'),
    },
  ],
  hrms_payroll: [
    {
      id: 'payroll_page',
      label: 'Payroll Management',
      icon: 'fas fa-calculator',
      checked: (perms) => perms.includes('manage_payroll_management'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'manage_payroll_management')
          : removePerm(perms, 'manage_payroll_management'),
    },
    {
      id: 'configure_payroll',
      label: 'Configure Payroll',
      icon: 'fas fa-cogs',
      checked: (perms) => perms.includes('configure_payroll'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'configure_payroll') : removePerm(perms, 'configure_payroll'),
    },
    {
      id: 'view_payroll',
      label: 'View Payroll',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_payroll'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'view_payroll') : removePerm(perms, 'view_payroll'),
    },
    {
      id: 'generate_payroll',
      label: 'Generate Payroll',
      icon: 'fas fa-file-invoice-dollar',
      checked: (perms) => perms.includes('generate_payroll'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'generate_payroll') : removePerm(perms, 'generate_payroll'),
    },
    {
      id: 'approve_payroll_org',
      label: 'Approve Payroll (Organization)',
      icon: 'fas fa-check-circle',
      checked: (perms) => perms.includes('approve_payroll_org'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'approve_payroll_org') : removePerm(perms, 'approve_payroll_org'),
    },
    {
      id: 'approve_payroll_admin',
      label: 'Approve Payroll (Admin)',
      icon: 'fas fa-user-shield',
      checked: (perms) => perms.includes('approve_payroll_admin'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'approve_payroll_admin') : removePerm(perms, 'approve_payroll_admin'),
    },
  ],
  integrations: [
    {
      id: 'whatsapp_page',
      label: 'WhatsApp',
      icon: 'fab fa-whatsapp',
      checked: (perms) => perms.includes('access_whatsapp'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_whatsapp') : removePerm(perms, 'access_whatsapp'),
    },
    {
      id: 'google_page',
      label: 'Google Ads',
      icon: 'fab fa-google',
      checked: (perms) => perms.includes('access_google_ads'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_google_ads') : removePerm(perms, 'access_google_ads'),
    },
    {
      id: 'ad_platforms_page',
      label: 'Ad Platforms',
      icon: 'fas fa-rectangle-ad',
      checked: (perms) => perms.includes('access_ad_platforms'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_ad_platforms') : removePerm(perms, 'access_ad_platforms'),
    },
    {
      id: 'calling_platforms_page',
      label: 'Calling Platforms',
      icon: 'fas fa-phone-volume',
      checked: (perms) => perms.includes('access_calling_platforms'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_calling_platforms') : removePerm(perms, 'access_calling_platforms'),
    },
    {
      id: 'website_integrations_page',
      label: 'Website Integrations',
      icon: 'fas fa-globe',
      checked: (perms) => perms.includes('access_website_integrations'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_website_integrations') : removePerm(perms, 'access_website_integrations'),
    },
    {
      id: 'webhook_integrations_page',
      label: 'Webhook Integrations',
      icon: 'fas fa-circle-nodes',
      checked: (perms) => perms.includes('access_webhook_integrations'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_webhook_integrations') : removePerm(perms, 'access_webhook_integrations'),
    }
  ],
  support_tickets: [
    {
      id: 'view_support_tickets_page',
      label: 'View All Support Tickets',
      icon: 'fas fa-headset',
      checked: (perms) => perms.includes('access_support_tickets'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_support_tickets') : removePerm(perms, 'access_support_tickets'),
    },
    {
      id: 'create_support_ticket',
      label: 'Create Support Ticket',
      icon: 'fas fa-plus-circle',
      checked: (perms) => perms.includes('create_support_ticket'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'create_support_ticket') : removePerm(perms, 'create_support_ticket'),
    },
    {
      id: 'resolve_support_ticket',
      label: 'Change Support Ticket Status',
      icon: 'fas fa-check-circle',
      checked: (perms) => perms.includes('resolve_support_ticket'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'resolve_support_ticket') : removePerm(perms, 'resolve_support_ticket'),
    },
  ],
  hrms: [
    {
      id: 'employee_profiles_page',
      label: 'Employees',
      icon: 'fas fa-id-card',
      checked: (perms) => perms.includes('view_employees'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'view_employees') : removePerm(perms, 'view_employees'),
    },
    {
      id: 'attendance_records_page',
      label: 'Attendance Records',
      icon: 'fas fa-list-ul',
      checked: (perms) => perms.includes('manage_attendance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_attendance') : removePerm(perms, 'manage_attendance'),
    },
    {
      id: 'manual_attendance_page',
      label: 'Manual Attendance',
      icon: 'fas fa-edit',
      checked: (perms) => perms.includes('manage_manual_attendance'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_manual_attendance') : removePerm(perms, 'manage_manual_attendance'),
    },
    {
      id: 'team_leaves_page',
      label: 'Team Leaves',
      icon: 'fas fa-users',
      checked: (perms) => perms.includes('approve_leaves'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'approve_leaves') : removePerm(perms, 'approve_leaves'),
    },
  ],
  hospital: [
    {
      id: 'hospital_module',
      label: 'Hospital Module',
      icon: 'fa-solid fa-house-medical',
      checked: (perms) => perms.includes('module_access_hospital'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'module_access_hospital') : removePerm(perms, 'module_access_hospital'),
    },
    {
      id: 'hospital_dashboard',
      label: 'Dashboard',
      icon: 'fa-solid fa-gauge-high',
      checked: (perms) => perms.includes('access_hospital_dashboard'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_hospital_dashboard') : removePerm(perms, 'access_hospital_dashboard'),
    },
    // IPD -- in-patient department.
    {
      id: 'hospital_ipd_view',
      label: 'View Wards & Beds',
      icon: 'fa-solid fa-hospital',
      checked: (perms) => perms.includes('access_hospital_ipd'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_hospital_ipd') : removePerm(perms, 'access_hospital_ipd'),
    },
    {
      id: 'hospital_ipd_manage',
      label: 'Manage Wards & Beds',
      icon: 'fa-solid fa-bed',
      checked: (perms) => perms.includes('manage_hospital_ipd'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_hospital_ipd') : removePerm(perms, 'manage_hospital_ipd'),
    },
    {
      id: 'hospital_ipd_admit',
      label: 'Admit / Transfer Patients',
      icon: 'fa-solid fa-bed-pulse',
      checked: (perms) => perms.includes('admit_hospital_patients'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'admit_hospital_patients')
          : removePerm(perms, 'admit_hospital_patients'),
    },
    {
      id: 'hospital_ipd_discharge',
      label: 'Discharge Patients',
      icon: 'fa-solid fa-door-open',
      checked: (perms) => perms.includes('discharge_hospital_patients'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'discharge_hospital_patients')
          : removePerm(perms, 'discharge_hospital_patients'),
    },
    {
      id: 'hospital_patients_view',
      label: 'View Patients',
      icon: 'fa-solid fa-hospital-user',
      checked: (perms) => perms.includes('access_hospital_patients'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_hospital_patients') : removePerm(perms, 'access_hospital_patients'),
    },
    {
      id: 'hospital_patients_manage',
      label: 'Register / Edit Patients',
      icon: 'fa-solid fa-user-plus',
      checked: (perms) => perms.includes('manage_hospital_patients'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_hospital_patients') : removePerm(perms, 'manage_hospital_patients'),
    },
    {
      id: 'hospital_medical_history',
      label: 'Medical History',
      icon: 'fa-solid fa-notes-medical',
      checked: (perms) => perms.includes('access_hospital_medical_history'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'access_hospital_medical_history')
          : removePerm(perms, 'access_hospital_medical_history'),
    },
    {
      id: 'hospital_appointments_view',
      label: 'View Appointments',
      icon: 'fa-solid fa-calendar-check',
      checked: (perms) => perms.includes('access_hospital_appointments'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'access_hospital_appointments')
          : removePerm(perms, 'access_hospital_appointments'),
    },
    {
      id: 'hospital_appointments_manage',
      label: 'Book / Edit Appointments',
      icon: 'fa-solid fa-calendar-plus',
      checked: (perms) => perms.includes('manage_hospital_appointments'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'manage_hospital_appointments')
          : removePerm(perms, 'manage_hospital_appointments'),
    },
    {
      id: 'hospital_appointments_cancel',
      label: 'Cancel Appointments',
      icon: 'fa-solid fa-calendar-xmark',
      checked: (perms) => perms.includes('cancel_hospital_appointments'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'cancel_hospital_appointments')
          : removePerm(perms, 'cancel_hospital_appointments'),
    },
    {
      id: 'hospital_doctors_manage',
      label: 'Manage Doctors',
      icon: 'fa-solid fa-user-doctor',
      checked: (perms) => perms.includes('manage_hospital_doctors'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_hospital_doctors') : removePerm(perms, 'manage_hospital_doctors'),
    },
    {
      id: 'hospital_staff_manage',
      label: 'Staff Logins',
      icon: 'fa-solid fa-id-badge',
      checked: (perms) => perms.includes('manage_hospital_staff'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_hospital_staff') : removePerm(perms, 'manage_hospital_staff'),
    },
    {
      id: 'hospital_doctor_schedule',
      label: 'Doctor Schedules',
      icon: 'fa-solid fa-clock',
      checked: (perms) => perms.includes('manage_hospital_doctor_schedule'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'manage_hospital_doctor_schedule')
          : removePerm(perms, 'manage_hospital_doctor_schedule'),
    },
    {
      id: 'hospital_departments_manage',
      label: 'Manage Departments',
      icon: 'fa-solid fa-sitemap',
      checked: (perms) => perms.includes('manage_hospital_departments'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'manage_hospital_departments')
          : removePerm(perms, 'manage_hospital_departments'),
    },
    {
      id: 'hospital_prescriptions_manage',
      label: 'Prescriptions',
      icon: 'fa-solid fa-file-prescription',
      checked: (perms) => perms.includes('manage_hospital_prescriptions'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'manage_hospital_prescriptions')
          : removePerm(perms, 'manage_hospital_prescriptions'),
    },
    {
      id: 'hospital_lab_view',
      label: 'View Lab',
      icon: 'fa-solid fa-flask-vial',
      checked: (perms) => perms.includes('access_hospital_lab'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_hospital_lab') : removePerm(perms, 'access_hospital_lab'),
    },
    {
      id: 'hospital_lab_results',
      label: 'Enter Lab Results',
      icon: 'fa-solid fa-microscope',
      checked: (perms) => perms.includes('enter_hospital_lab_results'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'enter_hospital_lab_results')
          : removePerm(perms, 'enter_hospital_lab_results'),
    },
    {
      id: 'hospital_lab_approve',
      label: 'Approve Lab Reports',
      icon: 'fa-solid fa-file-signature',
      checked: (perms) => perms.includes('approve_hospital_lab_reports'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'approve_hospital_lab_reports')
          : removePerm(perms, 'approve_hospital_lab_reports'),
    },
    {
      id: 'hospital_pharmacy_view',
      label: 'View Pharmacy',
      icon: 'fa-solid fa-pills',
      checked: (perms) => perms.includes('access_hospital_pharmacy'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'access_hospital_pharmacy')
          : removePerm(perms, 'access_hospital_pharmacy'),
    },
    {
      id: 'hospital_pharmacy_dispense',
      label: 'Dispense Medicines',
      icon: 'fa-solid fa-prescription-bottle-medical',
      checked: (perms) => perms.includes('dispense_hospital_pharmacy'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'dispense_hospital_pharmacy')
          : removePerm(perms, 'dispense_hospital_pharmacy'),
    },
    {
      id: 'hospital_stock_adjust',
      label: 'Adjust Stock',
      icon: 'fa-solid fa-sliders',
      checked: (perms) => perms.includes('adjust_hospital_stock'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'adjust_hospital_stock') : removePerm(perms, 'adjust_hospital_stock'),
    },
    {
      id: 'hospital_billing_view',
      label: 'View Billing',
      icon: 'fa-solid fa-file-invoice-dollar',
      checked: (perms) => perms.includes('access_hospital_billing'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'access_hospital_billing') : removePerm(perms, 'access_hospital_billing'),
    },
    {
      id: 'hospital_billing_manage',
      label: 'Create / Edit Invoices',
      icon: 'fa-solid fa-receipt',
      checked: (perms) => perms.includes('manage_hospital_billing'),
      toggle: (perms, checked) =>
        checked ? addPerm(perms, 'manage_hospital_billing') : removePerm(perms, 'manage_hospital_billing'),
    },
    {
      id: 'hospital_collect_payment',
      label: 'Collect Payments',
      icon: 'fa-solid fa-hand-holding-dollar',
      checked: (perms) => perms.includes('collect_hospital_payment'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'collect_hospital_payment')
          : removePerm(perms, 'collect_hospital_payment'),
    },
    {
      id: 'hospital_refund_payment',
      label: 'Refund Payments',
      icon: 'fa-solid fa-rotate-left',
      checked: (perms) => perms.includes('refund_hospital_payment'),
      toggle: (perms, checked) =>
        checked
          ? addPerm(perms, 'refund_hospital_payment')
          : removePerm(perms, 'refund_hospital_payment'),
    },
  ],
  factory: [
    {
      id: 'factory_view',
      label: 'View Stock and Papers',
      icon: 'fa-solid fa-boxes-stacked',
      checked: (perms) => perms.includes('access_factory'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'access_factory') : removePerm(perms, 'access_factory')),
    },
    {
      id: 'factory_store',
      label: 'Buy, Receive, Issue and Count',
      icon: 'fa-solid fa-dolly',
      checked: (perms) => perms.includes('manage_factory_store'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'manage_factory_store') : removePerm(perms, 'manage_factory_store')),
    },
    {
      id: 'factory_production',
      label: 'Enter Work Done',
      icon: 'fa-solid fa-hammer',
      checked: (perms) => perms.includes('manage_factory_production'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'manage_factory_production') : removePerm(perms, 'manage_factory_production')),
    },
    {
      id: 'factory_orders',
      label: 'Products, Customer Orders and Work Orders',
      icon: 'fa-solid fa-clipboard-list',
      checked: (perms) => perms.includes('manage_factory_orders'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'manage_factory_orders') : removePerm(perms, 'manage_factory_orders')),
    },
    {
      id: 'factory_dispatch',
      label: 'Send Goods and Make Bills',
      icon: 'fa-solid fa-file-invoice',
      checked: (perms) => perms.includes('manage_factory_dispatch'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'manage_factory_dispatch') : removePerm(perms, 'manage_factory_dispatch')),
    },
    {
      id: 'factory_wages',
      label: 'Wages',
      icon: 'fa-solid fa-hand-holding-dollar',
      checked: (perms) => perms.includes('manage_factory_wages'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'manage_factory_wages') : removePerm(perms, 'manage_factory_wages')),
    },
    {
      id: 'factory_manage',
      label: 'Settings, Stores, Stages and Cancelling',
      icon: 'fa-solid fa-sliders',
      checked: (perms) => perms.includes('manage_factory'),
      toggle: (perms, checked) => (checked ? addPerm(perms, 'manage_factory') : removePerm(perms, 'manage_factory')),
    },
  ],
  analytics: [],
  organizations_management: [],
  live_messages: [],
  personal_hrms: [],
}

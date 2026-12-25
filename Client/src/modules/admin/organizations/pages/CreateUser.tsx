import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import { UserService, type CreateUserRequest } from '@shared/api/userService'
import { FEATURE_DESCRIPTIONS, FEATURE_ICONS, CRM_FEATURES, HRMS_FEATURES } from '@shared/utils/features'
import {
  getAvailablePermissions,
  PERMISSION_DESCRIPTIONS,
  getPermissionsForFeature,
  stripPermissionsForFeatures,
  CRM_PERMISSIONS,
  HRMS_PERMISSIONS,
  CORE_PERMISSIONS,
  isPermissionAvailableForFeatures,
  getRequiredFeatureForPermission,
} from '@shared/utils/permissions'
import { derivePermissionsForFeatures, resolveEntitlementsForEditLoad } from '@shared/utils/roleEntitlementDefaults'
import { canConfigureHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly'
import type { CRMFeature, OrganizationPermission, CrmUserProfile } from '@shared/types/user'
import { SessionContextApi } from '@core/auth/sessionContextService'
import { validateFeatures } from '@shared/utils/features'
import {
  sanitizeAlphabeticInput,
  sanitizeEmailInput,
  validateNameInput,
  validateEmailFormat,
  validateInputLength,
  validatePasswordLength,
  MAX_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from '@shared/utils/inputSanitizers'
import { normalizePhone } from '@shared/utils/phoneUtils'
import PasswordInput from '@shared/components/PasswordInput'
import { CustomSelect } from '@shared/components/ui/CustomSelect'
import { ProjectService } from '@shared/api/projectService'
import { ProjectAgentService } from '@shared/api/projectAgentService'
import type { Project } from '@shared/types/project'
import { useProfile } from '@shared/hooks/useProfile'
import { usePermissions } from '@core/auth/permissions-context'
import { OrganizationLeadStatusService } from '@shared/api/organizationLeadStatusService'
import HierarchyVisibilityGrantsPanel from '@admin/organizations/components/HierarchyVisibilityGrantsPanel'
import FeaturePermissionsPanel, { type FeatureTab } from '@admin/organizations/components/FeaturePermissionsPanel'

// Defaults mapping
const ROLE_DEFAULT_FEATURES: Record<'hr' | 'manager' | 'agent' | 'other', CRMFeature[]> = {
  hr: ['hrms_employees', 'hrms_attendance', 'hrms_leaves', 'hrms_performance', 'hrms_appraisal', 'hrms_documents', 'hrms_tasks', 'hrms_recruitment', 'hrms_onboarding', 'hrms_departments', 'hrms_payroll', 'personal_hrms'],
  manager: ['leads', 'deals', 'calling', 'tasks', 'analytics', 'team_management', 'assignment_rules', 'personal_hrms'],
  agent: ['leads', 'deals', 'calling', 'tasks', 'analytics', 'personal_hrms'],
  other: ['personal_hrms']
}

const ROLE_DEFAULT_PERMISSIONS: Record<'hr' | 'manager' | 'agent' | 'other', OrganizationPermission[]> = {
  hr: [
    'create_employees',
    'view_employees',
    'edit_employees',
    'manage_attendance',
    'manage_manual_attendance',
    'approve_leaves',
    'manage_performance',
    'manage_documents',
    'manage_onboarding',
    'manage_offboarding',
    'edit_profile',
    'status_change',
    'reporting_manager',
    'working_shift',
    'working_days',
    'receive_leave',
    'create_hr_tasks',
    'change_team_password'
  ],
  manager: [
    'access_leads',
    'assign_lead',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_task_performance',
    'access_call_history',
    'access_caller_desk',
    'access_live_calls',
    'access_won_deals',
    'access_lost_deals',
    'create_task',
    'add_agents',
    'delete_agents',
    'module_access_leads',
    'module_access_deals',
    'module_access_calls',
    'module_access_tasks',
    'module_access_team',
    'view_plot_available',
    'view_tooltip_available',
    'view_plot_hold',
    'view_tooltip_hold',
    'available_for_calls',
    'edit_deal_stages',
    'edit_lead_status',
    'access_ad_platforms',
    'access_calling_platforms',
    'access_website_integrations',
    'access_webhook_integrations'
  ],
  agent: [
    'access_leads',
    'assign_lead',
    'access_lead_profile',
    'access_open_tasks',
    'access_closed_tasks',
    'access_call_history',
    'access_caller_desk',
    'access_live_calls',
    'access_won_deals',
    'access_lost_deals',
    'create_task',
    'module_access_leads',
    'module_access_deals',
    'module_access_calls',
    'module_access_tasks',
    'available_for_calls',
    'edit_deal_stages',
    'edit_lead_status',
    'access_ad_platforms',
    'access_calling_platforms',
    'access_website_integrations',
    'access_webhook_integrations'
  ],
  other: []
}

interface PageCheckbox {
  id: string
  label: string
  icon: string
  checked: (permissions: OrganizationPermission[]) => boolean
  toggle: (permissions: OrganizationPermission[], checked: boolean) => OrganizationPermission[]
  disabled?: (permissions: OrganizationPermission[]) => boolean
}

const FEATURE_PAGES: Partial<Record<CRMFeature, PageCheckbox[]>> = {
  leads: [
    {
      id: 'view_leads_page',
      label: 'View Leads page',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('access_leads'),
      toggle: (perms, checked) => {
        if (checked) {
          return Array.from(new Set([...perms, 'access_leads' as OrganizationPermission]))
        } else {
          return perms.filter((p) => p !== 'access_leads' && p !== 'access_leads_readonly')
        }
      }
    },
    {
      id: 'assign_lead',
      label: 'Assign Lead',
      icon: 'fas fa-user-tag',
      checked: (perms) => perms.includes('assign_lead'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'assign_lead' as OrganizationPermission]))
        : perms.filter((p) => p !== 'assign_lead')
    },
    {
      id: 'create_lead_page',
      label: 'Create Lead page',
      icon: 'fas fa-plus-circle',
      checked: (perms) => perms.includes('access_leads') && !perms.includes('access_leads_readonly'),
      toggle: (perms, checked) => {
        if (checked) {
          return Array.from(new Set([...perms, 'access_leads' as OrganizationPermission])).filter(p => p !== 'access_leads_readonly')
        } else {
          if (perms.includes('access_leads')) {
            return Array.from(new Set([...perms, 'access_leads_readonly' as OrganizationPermission]))
          }
          return perms
        }
      }
    },
    {
      id: 'import_leads_page',
      label: 'Import Leads page',
      icon: 'fas fa-file-import',
      checked: (perms) => perms.includes('export_leads'),
      toggle: (perms, checked) => {
        if (checked) {
          return Array.from(new Set([...perms, 'export_leads' as OrganizationPermission]))
        } else {
          return perms.filter((p) => p !== 'export_leads')
        }
      }
    },
    {
      id: 'available_for_calls',
      label: 'Available for calls',
      icon: 'fas fa-phone-volume',
      checked: (perms) => perms.includes('available_for_calls'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'available_for_calls' as OrganizationPermission]))
        : perms.filter((p) => p !== 'available_for_calls')
    },
    {
      id: 'edit_lead_status',
      label: 'Edit lead status',
      icon: 'fas fa-toggle-on',
      checked: (perms) => perms.includes('edit_lead_status'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'edit_lead_status' as OrganizationPermission]))
        : perms.filter((p) => p !== 'edit_lead_status')
    },
    {
      id: 'delete_lead_btn',
      label: 'Delete lead button',
      icon: 'fas fa-trash-alt',
      checked: (perms) => perms.includes('delete_lead_btn'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'delete_lead_btn' as OrganizationPermission]))
        : perms.filter((p) => p !== 'delete_lead_btn')
    }
  ],
  deals: [
    {
      id: 'view_deals_page',
      label: 'View Deals page',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('access_deals'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_deals' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_deals')
    },
    {
      id: 'won_deals_page',
      label: 'Won Deals page',
      icon: 'fas fa-trophy',
      checked: (perms) => perms.includes('access_won_deals'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_won_deals' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_won_deals')
    },
    {
      id: 'lost_deals_page',
      label: 'Lost Deals page',
      icon: 'fas fa-times-circle',
      checked: (perms) => perms.includes('access_lost_deals'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_lost_deals' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_lost_deals')
    },
    {
      id: 'reopen_requests_page',
      label: 'Reopen Requests page',
      icon: 'fas fa-folder-open',
      checked: (perms) => perms.includes('access_reopen_requests'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_reopen_requests' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_reopen_requests')
    },
    {
      id: 'edit_deal_stages',
      label: 'Edit deal stages',
      icon: 'fas fa-tasks',
      checked: (perms) => perms.includes('edit_deal_stages'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'edit_deal_stages' as OrganizationPermission]))
        : perms.filter((p) => p !== 'edit_deal_stages')
    }
  ],
  calling: [
    {
      id: 'call_history_page',
      label: 'Call History page',
      icon: 'fas fa-history',
      checked: (perms) => perms.includes('access_call_history'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_call_history' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_call_history')
    },
    {
      id: 'live_calls_page',
      label: 'Live Calls page',
      icon: 'fas fa-phone-volume',
      checked: (perms) => perms.includes('access_live_calls'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_live_calls' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_live_calls')
    }
  ],
  tasks: [
    {
      id: 'open_tasks_page',
      label: 'Open Tasks page',
      icon: 'fas fa-tasks',
      checked: (perms) => perms.includes('access_open_tasks'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_open_tasks' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_open_tasks')
    },
    {
      id: 'closed_tasks_page',
      label: 'Closed Tasks page',
      icon: 'fas fa-check-square',
      checked: (perms) => perms.includes('access_closed_tasks'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_closed_tasks' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_closed_tasks')
    },
    {
      id: 'task_performance_page',
      label: 'Task Performance page',
      icon: 'fas fa-chart-line',
      checked: (perms) => perms.includes('access_task_performance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_task_performance' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_task_performance')
    }
  ],
  assignment_rules: [
    {
      id: 'rules_page',
      label: 'Rules page',
      icon: 'fas fa-gavel',
      checked: (perms) => perms.includes('manage_assignment_rules'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_assignment_rules' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_assignment_rules')
    }
  ],
  team_management: [
    {
      id: 'team_members_page',
      label: 'Team Members page',
      icon: 'fas fa-users-cog',
      checked: (perms) => perms.includes('module_access_team'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'module_access_team' as OrganizationPermission]))
        : perms.filter((p) => p !== 'module_access_team')
    },
  ],
  units: [
    {
      id: 'projects_inventory_page',
      label: 'Projects / Inventory page',
      icon: 'fas fa-warehouse',
      checked: (perms) => perms.includes('module_access_inventory'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'module_access_inventory' as OrganizationPermission]))
        : perms.filter((p) => p !== 'module_access_inventory')
    },
    {
      id: 'overdue_price_units_page',
      label: 'Overdue Price Units page',
      icon: 'fas fa-clock',
      checked: (perms) => perms.includes('can_see_overdue_price'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'can_see_overdue_price' as OrganizationPermission]))
        : perms.filter((p) => p !== 'can_see_overdue_price')
    },
    {
      id: 'view_own_held_units',
      label: 'View own hold',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_own_held_units'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'view_own_held_units' as OrganizationPermission]))
        : perms.filter((p) => p !== 'view_own_held_units')
    },
    {
      id: 'view_own_strong_held_units',
      label: 'View own strong hold',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_own_strong_held_units'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'view_own_strong_held_units' as OrganizationPermission]))
        : perms.filter((p) => p !== 'view_own_strong_held_units')
    },
    {
      id: 'view_own_booked_units',
      label: 'View own booked',
      icon: 'fas fa-eye',
      checked: (perms) => perms.includes('view_own_booked_units'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'view_own_booked_units' as OrganizationPermission]))
        : perms.filter((p) => p !== 'view_own_booked_units')
    },
    {
      id: 'change_unit_status_via_deal_stages',
      label: 'Change status via deal stages',
      icon: 'fas fa-sync-alt',
      checked: (perms) => perms.includes('change_unit_status_via_deal_stages'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'change_unit_status_via_deal_stages' as OrganizationPermission]))
        : perms.filter((p) => p !== 'change_unit_status_via_deal_stages')
    },
    {
      id: 'access_all_org_agents_booked_by',
      label: 'Show all assign users in Units & Projects',
      icon: 'fas fa-users',
      checked: (perms) => perms.includes('access_all_org_agents_booked_by'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_all_org_agents_booked_by' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_all_org_agents_booked_by')
    },
    {
      id: 'units_grid_view',
      label: 'Full page (grid layout) access',
      icon: 'fas fa-th-large',
      checked: (perms) => perms.includes('access_units_grid_view'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_units_grid_view' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_units_grid_view' && p !== 'can_add_projects' && p !== 'can_edit_projects')
    },
    {
      id: 'can_add_projects',
      label: 'Add Project Button access',
      icon: 'fas fa-plus',
      checked: (perms) => perms.includes('can_add_projects') && perms.includes('access_units_grid_view'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'can_add_projects' as OrganizationPermission]))
        : perms.filter((p) => p !== 'can_add_projects'),
      disabled: (perms) => !perms.includes('access_units_grid_view')
    },
    {
      id: 'can_edit_projects',
      label: 'Edit Project Button access',
      icon: 'fas fa-edit',
      checked: (perms) => perms.includes('can_edit_projects') && perms.includes('access_units_grid_view'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'can_edit_projects' as OrganizationPermission]))
        : perms.filter((p) => p !== 'can_edit_projects'),
      disabled: (perms) => !perms.includes('access_units_grid_view')
    }
  ],
  hrms: [
    {
      id: 'employee_profiles_page',
      label: 'Employee profiles page',
      icon: 'fas fa-id-card',
      checked: (perms) => perms.includes('view_employees'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'view_employees' as OrganizationPermission]))
        : perms.filter((p) => p !== 'view_employees')
    },
    {
      id: 'attendance_logs_page',
      label: 'Attendance logs page',
      icon: 'fas fa-calendar-check',
      checked: (perms) => perms.includes('manage_attendance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_attendance' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_attendance')
    },
    {
      id: 'manual_attendance_page',
      label: 'Manual Attendance page',
      icon: 'fas fa-edit',
      checked: (perms) => perms.includes('manage_manual_attendance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_manual_attendance' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_manual_attendance')
    },
    {
      id: 'leave_requests_page',
      label: 'Leave requests page',
      icon: 'fas fa-envelope-open-text',
      checked: (perms) => perms.includes('approve_leaves'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'approve_leaves' as OrganizationPermission]))
        : perms.filter((p) => p !== 'approve_leaves')
    }
  ],
  hrms_employees: [
    {
      id: 'employee_profiles_page',
      label: 'Employee profiles page',
      icon: 'fas fa-id-card',
      checked: (perms) => perms.includes('view_employees'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'view_employees' as OrganizationPermission]))
        : perms.filter((p) => p !== 'view_employees')
    },
    {
      id: 'create_employee_page',
      label: 'Create Employee page',
      icon: 'fas fa-user-plus',
      checked: (perms) => perms.includes('create_employees'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'create_employees' as OrganizationPermission]))
        : perms.filter((p) => p !== 'create_employees')
    }
  ],
  hrms_attendance: [
    {
      id: 'attendance_logs_page',
      label: 'Attendance Records page',
      icon: 'fas fa-calendar-check',
      checked: (perms) => perms.includes('manage_attendance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_attendance' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_attendance')
    },
    {
      id: 'manual_attendance_page',
      label: 'Manual Attendance page',
      icon: 'fas fa-edit',
      checked: (perms) => perms.includes('manage_manual_attendance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_manual_attendance' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_manual_attendance')
    }
  ],
  hrms_leaves: [
    {
      id: 'leave_requests_page',
      label: 'Leave requests page',
      icon: 'fas fa-envelope-open-text',
      checked: (perms) => perms.includes('approve_leaves'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'approve_leaves' as OrganizationPermission]))
        : perms.filter((p) => p !== 'approve_leaves')
    },
    {
      id: 'manage_team_leaves_page',
      label: 'My Team Leaves page',
      icon: 'fas fa-users-cog',
      checked: (perms) => perms.includes('approve_leaves'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'approve_leaves' as OrganizationPermission]))
        : perms.filter((p) => p !== 'approve_leaves')
    }
  ],
  hrms_performance: [
    {
      id: 'performance_page',
      label: 'Performance monitoring page',
      icon: 'fas fa-chart-line',
      checked: (perms) => perms.includes('manage_performance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_performance' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_performance')
    }
  ],
  hrms_appraisal: [
    {
      id: 'appraisal_page',
      label: 'Appraisal Center page',
      icon: 'fas fa-award',
      checked: (perms) => perms.includes('manage_performance'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_performance' as OrganizationPermission]))
        : perms
    }
  ],
  hrms_documents: [
    {
      id: 'documents_page',
      label: 'Documents page',
      icon: 'fas fa-folder-open',
      checked: (perms) => perms.includes('manage_documents'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_documents' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_documents')
    }
  ],
  hrms_tasks: [
    {
      id: 'tasks_page',
      label: 'HRMS Task Management page',
      icon: 'fas fa-list-check',
      checked: (perms) => perms.includes('manage_hr_tasks'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_hr_tasks' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_hr_tasks')
    },
    {
      id: 'create_hr_tasks',
      label: 'Create Task Button',
      icon: 'fas fa-plus',
      checked: (perms) => perms.includes('create_hr_tasks'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'create_hr_tasks' as OrganizationPermission]))
        : perms.filter((p) => p !== 'create_hr_tasks')
    }
  ],
  hrms_recruitment: [
    {
      id: 'recruitment_page',
      label: 'Recruitment page',
      icon: 'fas fa-user-tie',
      checked: (perms) => perms.includes('recruitment'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'recruitment' as OrganizationPermission]))
        : perms.filter((p) => p !== 'recruitment')
    }
  ],
  hrms_onboarding: [
    {
      id: 'onboarding_page',
      label: 'Onboarding page',
      icon: 'fas fa-user-plus',
      checked: (perms) => perms.includes('manage_onboarding'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_onboarding' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_onboarding')
    },
    {
      id: 'offboarding_page',
      label: 'Offboarding page',
      icon: 'fas fa-user-minus',
      checked: (perms) => perms.includes('manage_offboarding'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_offboarding' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_offboarding')
    }
  ],
  hrms_departments: [
    {
      id: 'departments_page',
      label: 'Department Management page',
      icon: 'fas fa-sitemap',
      checked: (perms) => perms.includes('manage_departments'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_departments' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_departments')
    }
  ],
  hrms_payroll: [
    {
      id: 'payroll_page',
      label: 'Payroll Management page',
      icon: 'fas fa-calculator',
      checked: (perms) => perms.includes('manage_payroll_management'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'manage_payroll_management' as OrganizationPermission]))
        : perms.filter((p) => p !== 'manage_payroll_management')
    },
    {
      id: 'approve_payroll_admin',
      label: 'Approve Assignments & Payroll (Admin)',
      icon: 'fas fa-user-shield',
      checked: (perms) => perms.includes('approve_payroll_admin'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'approve_payroll_admin' as OrganizationPermission]))
        : perms.filter((p) => p !== 'approve_payroll_admin')
    }
  ],
  integrations: [
    {
      id: 'whatsapp_page',
      label: 'WhatsApp',
      icon: 'fab fa-whatsapp',
      checked: (perms) => perms.includes('access_whatsapp'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_whatsapp' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_whatsapp')
    },
    {
      id: 'google_page',
      label: 'Google Ads',
      icon: 'fab fa-google',
      checked: (perms) => perms.includes('access_google_ads'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_google_ads' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_google_ads')
    },
    {
      id: 'ad_platforms_page',
      label: 'Ad Platforms',
      icon: 'fas fa-rectangle-ad',
      checked: (perms) => perms.includes('access_ad_platforms'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_ad_platforms' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_ad_platforms')
    },
    {
      id: 'calling_platforms_page',
      label: 'Calling Platforms',
      icon: 'fas fa-phone-volume',
      checked: (perms) => perms.includes('access_calling_platforms'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_calling_platforms' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_calling_platforms')
    },
    {
      id: 'website_integrations_page',
      label: 'Website Integrations',
      icon: 'fas fa-globe',
      checked: (perms) => perms.includes('access_website_integrations'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_website_integrations' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_website_integrations')
    },
    {
      id: 'webhook_integrations_page',
      label: 'Webhook Integrations',
      icon: 'fas fa-circle-nodes',
      checked: (perms) => perms.includes('access_webhook_integrations'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_webhook_integrations' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_webhook_integrations')
    }
  ],
  support_tickets: [
    {
      id: 'view_support_tickets_page',
      label: 'View All Support Tickets',
      icon: 'fas fa-headset',
      checked: (perms) => perms.includes('access_support_tickets'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'access_support_tickets' as OrganizationPermission]))
        : perms.filter((p) => p !== 'access_support_tickets')
    },
    {
      id: 'create_support_ticket',
      label: 'Create Support Ticket',
      icon: 'fas fa-plus-circle',
      checked: (perms) => perms.includes('create_support_ticket'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'create_support_ticket' as OrganizationPermission]))
        : perms.filter((p) => p !== 'create_support_ticket')
    },
    {
      id: 'resolve_support_ticket',
      label: 'Change Support Ticket Status',
      icon: 'fas fa-check-circle',
      checked: (perms) => perms.includes('resolve_support_ticket'),
      toggle: (perms, checked) => checked
        ? Array.from(new Set([...perms, 'resolve_support_ticket' as OrganizationPermission]))
        : perms.filter((p) => p !== 'resolve_support_ticket')
    }
  ],
  analytics: [],
  organizations_management: [],
  live_messages: [],
  /**
   * personal_hrms: employee self-service toggle.
   * No per-page permissions needed — access is controlled at the feature level.
   */
  personal_hrms: []
}

export default function CreateUser() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const [searchParams] = useSearchParams()
  const userId = searchParams.get('userId')
  const queryOrgId = searchParams.get('organizationId')
  const isEditMode = !!userId

  // Form Fields
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [designation, setDesignation] = useState('')
  const [userOrgId, setUserOrgId] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [designationError, setDesignationError] = useState<string | null>(null)

  const INDIAN_MOBILE_LENGTH = 10

  const resolvedOrgId = queryOrgId || userOrgId || (profile?.role === 'organization' ? profile.id : profile?.organization_id)

  const sanitizePhoneInput = (value: string): string => {
    return value.replace(/\D/g, '').slice(0, INDIAN_MOBILE_LENGTH)
  }

  const validatePhoneInput = (value: string, allowIncomplete = false): string | null => {
    if (!value.trim()) {
      return null
    }
    const digitsOnly = value.replace(/\D/g, '')
    if (digitsOnly.length < INDIAN_MOBILE_LENGTH) {
      return allowIncomplete ? null : 'Phone number must be 10 digits'
    }
    if (!/^[6-9]\d{9}$/.test(digitsOnly)) {
      return 'Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9)'
    }
    return null
  }

  const getEmailValidationError = (value: string): string | null => {
    const lengthError = validateInputLength(value, 'email')
    if (lengthError) {
      return lengthError
    }
    if (value.trim()) {
      return validateEmailFormat(value)
    }
    return null
  }

  const getPasswordValidationError = (value: string, required = false): string | null => {
    if (!value.trim()) {
      return required ? 'Password is required' : null
    }
    return validatePasswordLength(value)
  }
  const [role, setRole] = useState<'hr' | 'manager' | 'agent' | 'other'>('agent')
  const [selectedProjects, setSelectedProjects] = useState<string[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [isProjDropdownOpen, setIsProjDropdownOpen] = useState(false)
  const projDropdownRef = useRef<HTMLDivElement>(null)

  // Hierarchy assignment
  const [selectedSupervisorId, setSelectedSupervisorId] = useState('')
  const [selectedHrManagerId, setSelectedHrManagerId] = useState('')
  const [hrmsTeamOnly, setHrmsTeamOnly] = useState(false)
  const showAllAssignableUsers =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    hasPermission('access_all_org_agents_booked_by')

  // Overrides & Options
  const [selectedFeatures, setSelectedFeatures] = useState<CRMFeature[]>([])
  const [selectedPermissions, setSelectedPermissions] = useState<OrganizationPermission[]>([])
  const [allUsers, setAllUsers] = useState<CrmUserProfile[]>([])
  const [orgStatuses, setOrgStatuses] = useState<string[]>([])
  const [userLeadStatuses, setUserLeadStatuses] = useState<string[]>([])
  const hasLoadedLeadStatuses = useRef(false)
  const [existingDesignations, setExistingDesignations] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [fetchingData, setFetchingData] = useState(true)
  const [userStatus, setUserStatus] = useState<string>('')
  /** Edit mode: skip role-default reset until API user row is loaded. */
  const editEntitlementsLoaded = useRef(false)
  /** Edit mode: apply role defaults only after the user changes role in the form. */
  const applyRoleDefaultsOnNextRoleChange = useRef(false)
  const [isStatusSubOpen, setIsStatusSubOpen] = useState(false)
  const [activeFeatureTab, setActiveFeatureTab] = useState<FeatureTab>('crm')

  const [expandedStatus, setExpandedStatus] = useState<Record<string, boolean>>({})
  const toggleStatusExpand = (statusKey: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setExpandedStatus((prev) => ({ ...prev, [statusKey]: !prev[statusKey] }))
  }

  const isCrmEnabledForOrg = useMemo(() => {
    if (!profile) return false
    if (profile.role === 'administrator') return true
    const userFeatures = (profile.features || []) as CRMFeature[]
    const coreCrm = CRM_FEATURES.filter((f) => f !== 'support_tickets')
    return coreCrm.some((f) => userFeatures.includes(f))
  }, [profile])

  const editLeadStatusChecked = selectedPermissions.includes('edit_lead_status')
  useEffect(() => {
    setIsStatusSubOpen(editLeadStatusChecked)
  }, [editLeadStatusChecked])

  const getEffectiveFeatures = useCallback((
    features: CRMFeature[] = selectedFeatures,
    activeRole: typeof role = role
  ): CRMFeature[] => {
    const base = [...features, 'personal_hrms' as CRMFeature]
    if (activeRole === 'hr') {
      return Array.from(new Set([...base, 'hrms']))
    }
    return Array.from(new Set(base))
  }, [selectedFeatures, role])

  // Close project dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (projDropdownRef.current && !projDropdownRef.current.contains(event.target as Node)) {
        setIsProjDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const supervisorOptions = allUsers.filter(
    (member) => member.id !== userId
  )
  const hrManagerOptions = allUsers.filter(
    (member) =>
      member.id !== userId &&
      (member.role === 'hr' || member.id === selectedHrManagerId)
  )

  const supervisorSelectOptions = useMemo(
    () => [
      { value: '', label: 'Select supervisor' },
      ...supervisorOptions.map((member) => ({
        value: member.id,
        label: `${member.name || member.email} (${member.role || 'No Role'})`,
      })),
    ],
    [supervisorOptions]
  )

  const hrManagerSelectOptions = useMemo(
    () => [
      { value: '', label: 'Select HR manager' },
      ...hrManagerOptions.map((member) => ({
        value: member.id,
        label: member.name || member.email || 'Unknown',
      })),
    ],
    [hrManagerOptions]
  )

  const canManageVisibilityGrants =
    profile?.role === 'organization' || profile?.role === 'administrator'

  const showVisibilityGrantsPanel =
    isEditMode && !!userId && canManageVisibilityGrants

  const showHrmsTeamOnlyToggle = useMemo(
    () => canConfigureHrmsTeamOnly({ role, permissions: selectedPermissions }),
    [role, selectedPermissions]
  )

  useEffect(() => {
    if (!showHrmsTeamOnlyToggle && hrmsTeamOnly) {
      setHrmsTeamOnly(false)
    }
  }, [showHrmsTeamOnlyToggle, hrmsTeamOnly])

  // Fetch initial option lists (organization members, unique designations, projects)
  useEffect(() => {
    if (!profile) return

    const userProfile = profile

    async function loadOptions() {
      try {
        setFetchingData(true)
        const [usersData, designationsData, projectsData] = await Promise.all([
          UserService.listUsers(showAllAssignableUsers ? { allOrgUsers: true } : undefined),
          UserService.getDesignations(),
          ProjectService.getProjects(userProfile)
        ])
        setAllUsers(usersData || [])
        setExistingDesignations(designationsData || [])
        setProjects(projectsData || [])
      } catch (err) {
        console.error('Error fetching initial options:', err)
      } finally {
        setFetchingData(false)
      }
    }
    loadOptions()
  }, [profile, showAllAssignableUsers])

  // Fetch organization lead statuses
  useEffect(() => {
    const fetchOrgStatuses = async () => {
      const targetOrgId = resolvedOrgId
      if (targetOrgId) {
        try {
          const statuses = await OrganizationLeadStatusService.getOrganizationStatuses(targetOrgId)
          const filtered = statuses.filter(s => OrganizationLeadStatusService.LEGACY_STATUSES.includes(s))
          setOrgStatuses(filtered)
          if (!isEditMode) {
            setUserLeadStatuses(filtered)
          }
        } catch (err) {
          console.error('Error fetching org statuses in CreateUser:', err)
          setOrgStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
          if (!isEditMode) {
            setUserLeadStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
          }
        }
      } else {
        setOrgStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
        if (!isEditMode) {
          setUserLeadStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
        }
      }
    }
    fetchOrgStatuses()
  }, [profile, isEditMode, queryOrgId, userOrgId])

  // Sync user lead statuses once org statuses are loaded (if not explicitly restricted in edit mode)
  useEffect(() => {
    if (orgStatuses.length > 0 && !hasLoadedLeadStatuses.current) {
      setUserLeadStatuses(orgStatuses)
    }
  }, [orgStatuses])

  // Load user details for edit mode when allUsers is ready
  useEffect(() => {
    if (!userId || allUsers.length === 0) return

    async function loadUserToEdit() {
      try {
        setFetchingData(true)
        const user = await UserService.getUserById(userId!)
        if (user) {
          setName(user.name || '')
          setEmail(user.email || '')
          const phoneDigits = normalizePhone(user.phone)
          setPhone(phoneDigits.length > INDIAN_MOBILE_LENGTH ? phoneDigits.slice(-INDIAN_MOBILE_LENGTH) : phoneDigits)
          setDesignation(user.designation || '')
          const userRole = user.role as typeof role
          setRole(userRole)
          setUserStatus(user.status || '')
          setUserOrgId(user.organization_id || '')

          const memberRole =
            userRole === 'hr' || userRole === 'manager' || userRole === 'agent' || userRole === 'other'
              ? userRole
              : null

          let loadedFeatures = Array.isArray(user.features)
            ? (user.features as CRMFeature[])
            : []
          let loadedPermissions: OrganizationPermission[] | null = Array.isArray(user.permissions)
            ? (user.permissions as OrganizationPermission[])
            : null

          if (memberRole) {
            const orgId = user.organization_id
            const orgFeaturesRaw = orgId ? await SessionContextApi.getOrganizationFeatures(orgId) : []
            const orgFeatures = validateFeatures(
              (Array.isArray(orgFeaturesRaw) ? orgFeaturesRaw : []).map(String)
            )
            const resolved = resolveEntitlementsForEditLoad({
              role: memberRole,
              orgFeatures,
              userPermissions: loadedPermissions,
              userFeatures: loadedFeatures,
            })
            loadedFeatures = resolved.features
            loadedPermissions = resolved.permissions
          } else if (loadedFeatures.length > 0 && (!loadedPermissions || loadedPermissions.length === 0)) {
            loadedPermissions = derivePermissionsForFeatures(
              loadedFeatures,
              userRole === 'hr' ? 'hr' : 'manager'
            )
          }

          setSelectedFeatures(loadedFeatures)
          setSelectedPermissions(loadedPermissions ?? [])
          editEntitlementsLoaded.current = true

          setSelectedSupervisorId(user.reporting_manager_id || '')
          setIsStatusSubOpen((loadedPermissions ?? []).includes('edit_lead_status'))
          setSelectedHrManagerId(user.hr_manager_id || '')
          setHrmsTeamOnly(user.hrms_team_only === true)
          if (user.lead_statuses && user.lead_statuses.length > 0) {
            setUserLeadStatuses(user.lead_statuses.filter(s => OrganizationLeadStatusService.LEGACY_STATUSES.includes(s)))
            hasLoadedLeadStatuses.current = true
          } else {
            setUserLeadStatuses([])
            hasLoadedLeadStatuses.current = false
          }

          try {
            const agentProjects = await ProjectAgentService.getAgentProjects(userId!)
            setSelectedProjects(agentProjects || [])
          } catch (projErr) {
            console.error('Error fetching agent projects:', projErr)
          }
        }
      } catch (err) {
        console.error('Error loading user for edit:', err)
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load user details for editing.'
        })
      } finally {
        setFetchingData(false)
      }
    }

    loadUserToEdit()
  }, [userId, allUsers])

  // Parse URL search parameters on mount (when allUsers are ready)
  useEffect(() => {
    if (isEditMode) return // Skip pre-selection parameters in edit mode

    const roleParam = searchParams.get('role')
    const managerIdParam = searchParams.get('managerId')

    if (roleParam && ['hr', 'manager', 'agent', 'other'].includes(roleParam)) {
      setRole(roleParam as 'hr' | 'manager' | 'agent' | 'other')
    }

    if (managerIdParam && allUsers.length > 0) {
      const managerUser = allUsers.find((u) => u.id === managerIdParam)
      if (managerUser) {
        if (managerUser.role === 'hr') {
          setSelectedHrManagerId(managerUser.id)
        } else {
          setSelectedSupervisorId(managerUser.id)
        }
      }
    }
  }, [searchParams, allUsers, isEditMode])

  // Auto-populate features and permissions when role changes (create mode, or manual role change in edit)
  useEffect(() => {
    if (isEditMode) {
      if (!editEntitlementsLoaded.current) {
        return
      }
      if (!applyRoleDefaultsOnNextRoleChange.current) {
        return
      }
      applyRoleDefaultsOnNextRoleChange.current = false
    }

    const defaultFeatures = ROLE_DEFAULT_FEATURES[role] || []
    const defaultPermissions = ROLE_DEFAULT_PERMISSIONS[role] || []

    if (!isCrmEnabledForOrg) {
      const coreCrm: CRMFeature[] = CRM_FEATURES.filter((f) => f !== 'support_tickets')
      const filteredFeatures = defaultFeatures.filter((f) => !coreCrm.includes(f))
      const filteredPermissions = defaultPermissions.filter((p) => !CRM_PERMISSIONS.includes(p))
      setSelectedFeatures(filteredFeatures)
      setSelectedPermissions(filteredPermissions)
    } else {
      setSelectedFeatures(defaultFeatures)
      setSelectedPermissions(defaultPermissions)
    }
  }, [role, isEditMode, isCrmEnabledForOrg])



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()

    const nextNameError = !trimmedName
      ? 'Please enter the full name'
      : validateNameInput(trimmedName)
    const nextEmailError = !trimmedEmail
      ? 'Please enter the email address'
      : getEmailValidationError(email)
    const nextPhoneError = validatePhoneInput(phone)
    const nextPasswordError = getPasswordValidationError(password, !isEditMode)
    const nextDesignationError = designation.trim()
      ? validateInputLength(designation, 'text')
      : null

    setNameError(nextNameError)
    setEmailError(nextEmailError)
    setPhoneError(nextPhoneError)
    setPasswordError(nextPasswordError)
    setDesignationError(nextDesignationError)

    const firstError = nextNameError || nextEmailError || nextPhoneError || nextPasswordError || nextDesignationError
    if (firstError) {
      const isRequired =
        firstError === 'Please enter the full name' ||
        firstError === 'Please enter the email address' ||
        firstError === 'Password is required'
      Swal.fire({
        icon: isRequired ? 'warning' : 'error',
        title: nextNameError
          ? 'Name Required'
          : nextEmailError
            ? (trimmedEmail ? 'Invalid Email' : 'Email Required')
            : nextPhoneError
              ? 'Invalid Phone Number'
              : nextPasswordError
                ? (nextPasswordError === 'Password is required' ? 'Password Required' : 'Weak Password')
                : 'Invalid Designation',
        text: firstError,
      })
      return
    }

    const resolvedReportingManagerId = selectedSupervisorId || null
    const resolvedHrManagerId = selectedHrManagerId || null

    try {
      setLoading(true)
      let resolvedFeatures = getEffectiveFeatures()
      let resolvedPermissions = stripPermissionsForFeatures(
        selectedPermissions,
        resolvedFeatures
      )

      if (!isCrmEnabledForOrg) {
        const coreCrm: CRMFeature[] = CRM_FEATURES.filter((f) => f !== 'support_tickets')
        resolvedFeatures = resolvedFeatures.filter((f) => !coreCrm.includes(f))
        resolvedPermissions = resolvedPermissions.filter((p) => !CRM_PERMISSIONS.includes(p))
      }

      const sharedFields = {
        name: trimmedName,
        email: trimmedEmail,
        phone: phone.trim() || undefined,
        role,
        reporting_manager_id: resolvedReportingManagerId,
        hr_manager_id: resolvedHrManagerId,
        designation: designation.trim() || null,
        features: resolvedFeatures,
        permissions: resolvedPermissions,
        projectIds: selectedProjects,
        lead_statuses: userLeadStatuses,
        organization_id: resolvedOrgId || undefined,
        ...(showHrmsTeamOnlyToggle ? { hrms_team_only: hrmsTeamOnly } : { hrms_team_only: false }),
      }

      let success = false
      let msg = ''

      if (isEditMode && userId) {
        const updatePayload: Partial<CrmUserProfile> = {
          ...sharedFields,
          ...(password.trim() ? { password: password.trim() } : {}),
        }
        if (userStatus === 'pending') {
          updatePayload.status = 'active'
        }
        const response = await UserService.updateEmployeeProfile(userId, updatePayload)
        success = !!response
        msg = userStatus === 'pending'
          ? 'Access granted! User is now active.'
          : 'User profile updated successfully!'
      } else {
        const createPayload: CreateUserRequest = {
          ...sharedFields,
          password: password.trim(),
        }
        const response = await UserService.createUser(createPayload)
        success = response.success
        msg = 'User created successfully!'
      }

      if (success) {
        Swal.fire({
          icon: 'success',
          title: 'Success',
          text: msg,
          confirmButtonColor: 'var(--color-primary)'
        }).then(() => {
          navigate('/organization/team')
        })
      } else {
        throw new Error('Operation failed')
      }
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'An error occurred.'
      Swal.fire({
        icon: 'error',
        title: isEditMode ? 'Update Failed' : 'Creation Failed',
        text: message
      })
    } finally {
      setLoading(false)
    }
  }

  const renderLeadsExtra = () => {
    if (orgStatuses.length === 0) return null
    const isEditLeadStatusEnabled = selectedPermissions.includes('edit_lead_status')
    return (
      <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <div className={`text-xs font-bold uppercase tracking-wider ${
            isEditLeadStatusEnabled ? 'text-neutral-500' : 'text-neutral-300'
          }`}>
            Allowed Lead Statuses
          </div>
          <div className="flex items-center gap-2">
            {isEditLeadStatusEnabled && isStatusSubOpen && (
              <button
                type="button"
                onClick={() => {
                  const allSelected = orgStatuses.every(s => userLeadStatuses.includes(s))
                  if (allSelected) {
                    setUserLeadStatuses([])
                  } else {
                    setUserLeadStatuses(orgStatuses)
                  }
                }}
                className="text-xs text-primary font-semibold hover:underline cursor-pointer"
              >
                {orgStatuses.every(s => userLeadStatuses.includes(s)) ? 'Deselect All' : 'Select All'}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (isEditLeadStatusEnabled) {
                  setIsStatusSubOpen(!isStatusSubOpen)
                }
              }}
              disabled={!isEditLeadStatusEnabled}
              className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                !isEditLeadStatusEnabled
                  ? 'opacity-40 cursor-not-allowed text-neutral-300'
                  : 'hover:bg-gray-100 text-neutral-500 cursor-pointer'
              }`}
              title={!isEditLeadStatusEnabled ? 'Enable "Edit lead status" to configure allowed statuses' : (isStatusSubOpen ? 'Collapse statuses' : 'Expand statuses')}
            >
              <i className={`fas fa-chevron-${(isStatusSubOpen && isEditLeadStatusEnabled) ? 'up' : 'down'} text-[10px]`}></i>
            </button>
          </div>
        </div>

        {(isStatusSubOpen && isEditLeadStatusEnabled) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pl-4 border-l-2 border-primary/20">
            {orgStatuses.map((statusName) => {
              const isStatusChecked = userLeadStatuses.includes(statusName)
              return (
                <label
                  key={statusName}
                  className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs transition-all bg-white ${
                    !isEditLeadStatusEnabled
                      ? 'opacity-50 cursor-not-allowed border-gray-100 bg-gray-50 text-neutral-400'
                      : isStatusChecked
                        ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800 cursor-pointer'
                        : 'border-gray-200 hover:border-gray-300 cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isStatusChecked && isEditLeadStatusEnabled}
                    disabled={!isEditLeadStatusEnabled}
                    onChange={(e) => {
                      if (!isEditLeadStatusEnabled) return
                      if (e.target.checked) {
                        setUserLeadStatuses((prev) => [...prev, statusName])
                      } else {
                        setUserLeadStatuses((prev) => prev.filter((s) => s !== statusName))
                      }
                    }}
                    className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 disabled:cursor-not-allowed"
                  />
                  <div className={`font-semibold ${!isEditLeadStatusEnabled ? 'text-neutral-400' : 'text-neutral-700'}`}>{statusName}</div>
                </label>
              )
            })}
          </div>
        )}
        
        {!isEditLeadStatusEnabled && (
          <div className="text-[11px] text-neutral-400 italic mt-1">
            Please enable "Edit lead status" permission above to configure allowed lead statuses.
          </div>
        )}
      </div>
    )
  }

  const renderUnitsExtra = () => {
    return (
      <>
        {projects.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()} ref={projDropdownRef}>
            <div className="text-xs font-bold text-neutral-500 uppercase tracking-wider mb-2">
              Assign Projects
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsProjDropdownOpen(!isProjDropdownOpen)}
                className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary border-gray-300 bg-white text-xs text-left flex justify-between items-center text-neutral-700 font-semibold shadow-sm"
              >
                <span>
                  {selectedProjects.length === 0
                    ? 'Select Projects...'
                    : `${selectedProjects.length} Project(s) Selected`}
                </span>
                <i className={`fas fa-chevron-${isProjDropdownOpen ? 'up' : 'down'} text-neutral-400 text-[10px]`}></i>
              </button>

              {isProjDropdownOpen && (
                <div className="absolute z-20 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto p-2 space-y-1">
                  <label
                    className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all ${
                      projects.every(p => selectedProjects.includes(p.id))
                        ? 'bg-primary/5 border-primary/20 shadow-sm font-semibold'
                        : 'bg-white border-transparent hover:bg-gray-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={projects.every(p => selectedProjects.includes(p.id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedProjects(projects.map(p => p.id))
                        } else {
                          setSelectedProjects([])
                        }
                      }}
                      className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                    />
                    <div className="font-semibold text-primary">Select All Projects</div>
                  </label>
                  {projects.map((proj) => {
                    const isProjChecked = selectedProjects.includes(proj.id)
                    return (
                      <label
                        key={proj.id}
                        className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all ${
                          isProjChecked
                            ? 'bg-primary/5 border-primary/20 shadow-sm font-semibold'
                            : 'bg-white border-transparent hover:bg-gray-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isProjChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedProjects((prev) => [...prev, proj.id])
                            } else {
                              setSelectedProjects((prev) => prev.filter((id) => id !== proj.id))
                            }
                          }}
                          className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                        />
                        <div className="font-semibold text-neutral-700">{proj.name}</div>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </>
    )
  }

  if (fetchingData) {
    return (
      <div className="mx-auto flex min-h-[400px] w-full max-w-7xl items-center justify-center px-4 py-6">
        <i className="fas fa-spinner fa-spin text-2xl text-primary" aria-hidden="true"></i>
        <span className="sr-only">Loading user form...</span>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6">
      {/* Page Header */}
      <div className="mb-8 flex items-center gap-4">
        <button
          onClick={() => navigate('/organization/team')}
          className="w-10 h-10 rounded-xl border bg-background-secondary flex items-center justify-center text-neutral-600 hover:text-neutral-900 shadow-sm transition-all duration-200"
          title="Back to Team"
        >
          <i className="fas fa-chevron-left text-sm"></i>
        </button>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">
            {isEditMode ? 'Edit User' : 'Create User'}
          </h1>
          <p className="text-neutral-600 text-lg">
            {isEditMode
              ? 'Update member profile details, role hierarchy, module features, and permissions overrides.'
              : 'Add a new member to your team and configure their profile, role hierarchy, module features, and permissions overrides.'}
          </p>
        </div>
      </div>

      {isEditMode && userStatus === 'pending' && (
        <div className="mb-6 flex items-start gap-4 rounded-xl border border-warning bg-warning-light p-4 shadow-sm">
          <div className="w-10 h-10 rounded-lg bg-warning-light flex items-center justify-center flex-shrink-0">
            <i className="fas fa-clock text-warning text-lg"></i>
          </div>
          <div>
            <p className="text-sm font-bold text-warning-dark">
              <i className="fas fa-hourglass-half mr-1.5"></i>
              Pending — Awaiting Permission Grant
            </p>
            <p className="text-xs text-neutral-600 mt-0.5">
              This user was created via onboarding and is not yet active. Review their permissions below, then click
              <strong> &ldquo;Grant Access &amp; Save&rdquo;</strong> to activate their account.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Main Details Panel */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-gray-200">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
            <i className={isEditMode ? "fas fa-user-edit w-5 h-5 mr-2 text-neutral-600" : "fas fa-user-plus w-5 h-5 mr-2 text-neutral-600"}></i>
            Basic Details
          </h2>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                Full Name <span className="text-error">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                  <i className="fas fa-user"></i>
                </span>
                <input
                  type="text"
                  required
                  placeholder="Enter full name"
                  value={name}
                  maxLength={MAX_NAME_LENGTH}
                  onChange={(e) => {
                    const originalValue = e.target.value
                    const sanitized = sanitizeAlphabeticInput(originalValue)
                    setName(sanitized)
                    setNameError(validateNameInput(sanitized, originalValue))
                  }}
                  onBlur={(e) => {
                    const trimmed = e.target.value.trim()
                    setNameError(
                      !trimmed ? 'Please enter the full name' : validateNameInput(trimmed)
                    )
                  }}
                  className={`w-full pl-10 pr-3 py-2 border rounded-lg focus:ring-primary focus:border-primary ${
                    nameError ? 'border-error focus:ring-error' : 'border-gray-300'
                  }`}
                />
              </div>
              {nameError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {nameError}
                </p>
              )}
            </div>

            {/* Email Address */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                Email Address <span className="text-error">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                  <i className="fas fa-envelope"></i>
                </span>
                <input
                  type="email"
                  required
                  placeholder="Enter email address"
                  value={email}
                  maxLength={MAX_EMAIL_LENGTH}
                  onChange={(e) => {
                    const sanitized = sanitizeEmailInput(e.target.value)
                    setEmail(sanitized)
                    setEmailError(getEmailValidationError(sanitized))
                  }}
                  onBlur={(e) => {
                    const trimmed = e.target.value.trim()
                    setEmailError(
                      !trimmed ? 'Please enter the email address' : getEmailValidationError(e.target.value)
                    )
                  }}
                  className={`w-full pl-10 pr-3 py-2 border rounded-lg focus:ring-primary focus:border-primary ${
                    emailError ? 'border-error focus:ring-error' : 'border-gray-300'
                  }`}
                />
              </div>
              {emailError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {emailError}
                </p>
              )}
            </div>

            {/* Mobile Number */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                Mobile Number (Indian 10-digit)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                  <i className="fas fa-phone"></i>
                </span>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={phone}
                  maxLength={INDIAN_MOBILE_LENGTH}
                  inputMode="numeric"
                  onChange={(e) => {
                    const sanitized = sanitizePhoneInput(e.target.value)
                    setPhone(sanitized)
                    setPhoneError(validatePhoneInput(sanitized, true))
                  }}
                  onBlur={(e) => {
                    setPhoneError(validatePhoneInput(e.target.value))
                  }}
                  className={`w-full pl-10 pr-3 py-2 border rounded-lg focus:ring-primary focus:border-primary ${
                    phoneError ? 'border-error focus:ring-error' : 'border-gray-300'
                  }`}
                />
              </div>
              {phoneError ? (
                <p className="mt-1 text-xs text-error" role="alert">
                  {phoneError}
                </p>
              ) : (
                <p className="text-xs text-neutral-500 mt-1">
                  Optional. Enter 10 digits starting with 6, 7, 8, or 9.
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                Password
                {!isEditMode && <span className="text-error"> *</span>}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-gray-400">
                  <i className="fas fa-key"></i>
                </span>
                <PasswordInput
                  placeholder={
                    isEditMode ? 'Leave empty for same password' : 'Enter password'
                  }
                  value={password}
                  required={!isEditMode}
                  minLength={MIN_PASSWORD_LENGTH}
                  maxLength={MAX_PASSWORD_LENGTH}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setPasswordError(getPasswordValidationError(e.target.value, !isEditMode))
                  }}
                  onBlur={(e) => {
                    setPasswordError(getPasswordValidationError(e.target.value, !isEditMode))
                  }}
                  className={`w-full rounded-lg border py-2 pl-10 focus:border-primary focus:ring-primary focus:outline-none ${
                    passwordError ? 'border-error focus:ring-error' : 'border-gray-300'
                  }`}
                />
              </div>
              {passwordError ? (
                <p className="mt-1 text-xs text-error" role="alert">
                  {passwordError}
                </p>
              ) : (
                <p className="mt-1 text-xs text-neutral-500">
                  {isEditMode
                    ? 'Leave empty to keep the same password.'
                    : 'Password is required.'}{' '}
                  Must be {MIN_PASSWORD_LENGTH}-{MAX_PASSWORD_LENGTH} characters
                  {isEditMode ? ' when changing.' : '.'}
                </p>
              )}
            </div>

            {/* Designation suggestions */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                Designation
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                  <i className="fas fa-briefcase"></i>
                </span>
                <input
                  list="designations-list"
                  type="text"
                  placeholder="e.g. Sales Executive"
                  value={designation}
                  onChange={(e) => {
                    setDesignation(e.target.value)
                    setDesignationError(
                      e.target.value.trim() ? validateInputLength(e.target.value, 'text') : null
                    )
                  }}
                  onBlur={(e) => {
                    setDesignationError(
                      e.target.value.trim() ? validateInputLength(e.target.value, 'text') : null
                    )
                  }}
                  className={`w-full pl-10 pr-3 py-2 border rounded-lg focus:ring-primary focus:border-primary ${
                    designationError ? 'border-error focus:ring-error' : 'border-gray-300'
                  }`}
                />
                <datalist id="designations-list">
                  {existingDesignations.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              {designationError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {designationError}
                </p>
              )}
            </div>
          </div>
        </div>
        

        {/* Role & Hierarchy Panel */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-gray-200">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
            <i className="fas fa-sitemap w-5 h-5 mr-2 text-neutral-600"></i>
            Role &amp; Hierarchy
          </h2>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* System Role */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                System Role <span className="text-error">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                  <i className="fas fa-user-tag"></i>
                </span>
                <CustomSelect
                  value={role}
                  onChange={(val: string | number) => {
                    if (isEditMode) {
                      applyRoleDefaultsOnNextRoleChange.current = true
                    }
                    setRole(String(val) as 'hr' | 'manager' | 'agent' | 'other')
                  }}
                  options={[
                    { value: 'agent', label: 'Agent' },
                    { value: 'manager', label: 'Manager' },
                    { value: 'hr', label: 'HR' },
                    { value: 'other', label: 'Other' },
                  ]}
                  fullWidth
                  searchable={false}
                  triggerClassName="pl-10"
                />
              </div>
            </div>

            {/* Assigned Supervisor */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                Assigned Supervisor
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-gray-400">
                  <i className="fas fa-user-tie"></i>
                </span>
                <CustomSelect
                  value={selectedSupervisorId}
                  onChange={(val: string | number) => setSelectedSupervisorId(String(val))}
                  options={supervisorSelectOptions}
                  placeholder="Select supervisor"
                  fullWidth
                  searchable
                  triggerClassName="pl-10"
                  listMaxHeightClass="max-h-52"
                />
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Optional. When empty, this user reports directly to the organization.
              </p>
            </div>

            {/* HR Manager */}
            <div>
              <label className="block text-sm font-semibold text-neutral-700 mb-1">
                HR Manager
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-gray-400">
                  <i className="fas fa-users"></i>
                </span>
                <CustomSelect
                  value={selectedHrManagerId}
                  onChange={(val: string | number) => setSelectedHrManagerId(String(val))}
                  options={hrManagerSelectOptions}
                  placeholder="Select HR manager"
                  fullWidth
                  searchable
                  triggerClassName="pl-10"
                  listMaxHeightClass="max-h-52"
                />
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Optional. Used only for HRMS workflows (leaves, onboarding, etc.). Does not change team hierarchy.
              </p>
            </div>

            {showHrmsTeamOnlyToggle && (
              <div className="md:col-span-2">
                <label className="flex items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hrmsTeamOnly}
                    onChange={(e) => setHrmsTeamOnly(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-neutral-300 text-primary focus:ring-primary"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-neutral-800">
                      Team-only HRMS mode
                    </span>
                    <span className="block text-xs text-neutral-600 mt-1">
                      Hide My Attendance and My Leaves for this user. They can still manage team attendance,
                      team leaves, and assignments, but will not appear in attendance or leave employee lists.
                    </span>
                  </span>
                </label>
              </div>
            )}
          </div>
        </div>

        {showVisibilityGrantsPanel && userId && (
          <HierarchyVisibilityGrantsPanel
            viewerId={userId}
            organizationUsers={allUsers}
            canManage={canManageVisibilityGrants}
            organizationId={resolvedOrgId || undefined}
            className="mb-0"
          />
        )}

        {/* Access Configuration: Features & Permissions */}
        <FeaturePermissionsPanel
          selectedFeatures={selectedFeatures}
          selectedPermissions={selectedPermissions}
          onFeaturesChange={setSelectedFeatures}
          onPermissionsChange={setSelectedPermissions}
          activeTab={activeFeatureTab}
          onTabChange={setActiveFeatureTab}
          allowedFeatures={(profile?.role !== 'administrator' && profile?.features) ? profile.features : undefined}
          allowedPermissions={(profile?.role !== 'administrator' && profile?.permissions) ? profile.permissions : undefined}
          renderLeadsExtra={renderLeadsExtra}
          renderUnitsExtra={renderUnitsExtra}
        />

        {/* Action Buttons */}
        <div className="flex justify-end gap-4 border-t pt-6">
          <button
            type="button"
            disabled={loading}
            onClick={() => navigate('/organization/team')}
            className="px-6 py-2 border rounded-lg hover:bg-gray-50 text-neutral-700 font-semibold shadow-sm transition-all duration-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white font-semibold shadow-md shadow-primary/20 hover:shadow-primary/30 hover:-translate-y-0.5 transition-all duration-200 flex items-center gap-2"
          >
            {loading ? (
              <>
                <i className="fas fa-spinner fa-spin"></i> {isEditMode ? 'Saving...' : 'Creating...'}
              </>
            ) : (
              <>
                <i className={isEditMode && userStatus === 'pending' ? 'fas fa-key' : isEditMode ? 'fas fa-save' : 'fas fa-user-plus'}></i>
                {isEditMode && userStatus === 'pending'
                  ? 'Grant Access & Save'
                  : isEditMode
                    ? 'Save Changes'
                    : 'Create User'}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

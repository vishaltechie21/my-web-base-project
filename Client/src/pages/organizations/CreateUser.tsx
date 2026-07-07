import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import { UserService, type CreateUserRequest } from '../../services/userService'
import { FEATURE_DESCRIPTIONS, FEATURE_ICONS, CRM_FEATURES, HRMS_FEATURES } from '../../utils/features'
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
} from '../../utils/permissions'
import { derivePermissionsForFeatures, resolveEntitlementsForEditLoad } from '../../utils/roleEntitlementDefaults'
import { canConfigureHrmsTeamOnly } from '../../utils/hrmsTeamOnly'
import type { CRMFeature, OrganizationPermission, CrmUserProfile } from '../../types/user'
import { SessionContextApi } from '../../services/sessionContextService'
import { validateFeatures } from '../../utils/features'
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
} from '../../utils/inputSanitizers'
import { normalizePhone } from '../../utils/phoneUtils'
import PasswordInput from '../../components/PasswordInput'
import { CustomSelect } from '../../components/ui/CustomSelect'
import { ProjectService } from '../../services/projectService'
import { ProjectAgentService } from '../../services/projectAgentService'
import type { Project } from '../../types/project'
import { useProfile } from '../../hooks/useProfile'
import { usePermissions } from '../../components/layout/permissions-context'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import HierarchyVisibilityGrantsPanel from '../../components/organizations/HierarchyVisibilityGrantsPanel'

// Defaults mapping
const ROLE_DEFAULT_FEATURES: Record<'hr' | 'manager' | 'agent' | 'other', CRMFeature[]> = {
  hr: ['hrms_employees', 'hrms_attendance', 'hrms_leaves', 'hrms_performance', 'hrms_appraisal', 'hrms_documents', 'hrms_tasks', 'hrms_recruitment', 'hrms_onboarding', 'hrms_departments', 'hrms_payroll'],
  manager: ['leads', 'deals', 'calling', 'tasks', 'analytics', 'team_management', 'assignment_rules'],
  agent: ['leads', 'deals', 'calling', 'tasks', 'analytics'],
  other: []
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
    'edit_lead_status'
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
  const isEditMode = !!userId

  // Form Fields
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [designation, setDesignation] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [designationError, setDesignationError] = useState<string | null>(null)

  const INDIAN_MOBILE_LENGTH = 10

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
  const [expandedFeatures, setExpandedFeatures] = useState<CRMFeature[]>([])
  const [coreExpanded, setCoreExpanded] = useState(false)
  const [isAddUserSubOpen, setIsAddUserSubOpen] = useState(false)
  const [isStatusSubOpen, setIsStatusSubOpen] = useState(false)
  const [activeFeatureTab, setActiveFeatureTab] = useState<'crm' | 'hrms'>('crm')
  // CRM sub-group expanded state: each feature group is independently collapsible, all closed by default
  const [crmGroupExpanded, setCrmGroupExpanded] = useState<Record<string, boolean>>({
    leads: true,
    deals: true,
    hrms_employees: true,
    hrms_attendance: true,
    hrms_leaves: true,
    hrms_payroll: true,
    hrms_documents: true,
    hrms_departments: true
  })
  const toggleCrmGroup = (key: string) =>
    setCrmGroupExpanded((prev) => ({ ...prev, [key]: !prev[key] }))

  const [expandedStatus, setExpandedStatus] = useState<Record<string, boolean>>({})
  const toggleStatusExpand = (statusKey: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setExpandedStatus((prev) => ({ ...prev, [statusKey]: !prev[statusKey] }))
  }

  const toggleFeatureExpand = (feature: CRMFeature, e: React.MouseEvent) => {
    e.stopPropagation()
    setExpandedFeatures((prev) =>
      prev.includes(feature) ? prev.filter((f) => f !== feature) : [...prev, feature]
    )
  }

  const handlePageCheckboxToggle = (feature: CRMFeature, pageId: string, checked: boolean) => {
    const pages = FEATURE_PAGES[feature] || []
    const page = pages.find((p) => p.id === pageId)
    if (!page) return

    const nextPermissions = page.toggle(selectedPermissions, checked)
    setSelectedPermissions(nextPermissions)

    if (checked && !selectedFeatures.includes(feature)) {
      setSelectedFeatures((prev) => [...prev, feature])
    }

    if (pageId === 'edit_lead_status') {
      setIsStatusSubOpen(checked)
    }
  }

  const visibleCorePermissions = CORE_PERMISSIONS.filter((perm) =>
    isPermissionAvailableForFeatures(perm, selectedFeatures) &&
    perm !== 'add_managers' &&
    perm !== 'add_agents'
  )
  const visibleCrmPermissions = CRM_PERMISSIONS.filter((perm) =>
    isPermissionAvailableForFeatures(perm, selectedFeatures)
  )
  const visibleHrmsPermissions = HRMS_PERMISSIONS.filter((perm) =>
    isPermissionAvailableForFeatures(perm, selectedFeatures)
  )

  const getEffectiveFeatures = useCallback((
    features: CRMFeature[] = selectedFeatures,
    activeRole: typeof role = role
  ): CRMFeature[] => {
    if (activeRole === 'hr') {
      return Array.from(new Set([...features, 'hrms']))
    }
    return features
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
      const targetOrgId = profile?.role === 'organization' ? profile.id : profile?.organization_id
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
  }, [profile, isEditMode])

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
    setSelectedFeatures(ROLE_DEFAULT_FEATURES[role])
    setSelectedPermissions(ROLE_DEFAULT_PERMISSIONS[role])
  }, [role, isEditMode])

  // Handlers
  const handleFeatureToggle = (feature: CRMFeature) => {
    const isRemoving = selectedFeatures.includes(feature)
    const nextFeatures = isRemoving
      ? selectedFeatures.filter((f) => f !== feature)
      : [...selectedFeatures, feature]

    setSelectedFeatures(nextFeatures)

    const featurePerms = getPermissionsForFeature(feature)
    if (isRemoving) {
      setSelectedPermissions((prev) => prev.filter((p) => !featurePerms.includes(p)))
    } else {
      setSelectedPermissions((prev) => Array.from(new Set([...prev, ...featurePerms])))
    }
  }

  const handleSubPermissionToggle = (feature: CRMFeature, permission: OrganizationPermission) => {
    const isChecked = selectedPermissions.includes(permission)
    let nextPermissions: OrganizationPermission[]

    if (isChecked) {
      nextPermissions = selectedPermissions.filter((p) => p !== permission)
    } else {
      nextPermissions = [...selectedPermissions, permission]
    }

    setSelectedPermissions(nextPermissions)

    if (!isChecked && !selectedFeatures.includes(feature)) {
      setSelectedFeatures((prev) => [...prev, feature])
    }
  }

  const handleSelectAllFeatures = () => {
    if (activeFeatureTab === 'crm') {
      const crmFeatures = CRM_FEATURES
      const crmPermissions = getAvailablePermissions().filter(p => {
        const feat = getRequiredFeatureForPermission(p)
        return feat && crmFeatures.includes(feat)
      })
      setSelectedFeatures(prev => Array.from(new Set([...prev.filter(f => f.startsWith('hrms_')), ...crmFeatures])))
      setSelectedPermissions(prev => Array.from(new Set([...prev.filter(p => {
        const feat = getRequiredFeatureForPermission(p)
        return !feat || !crmFeatures.includes(feat)
      }), ...crmPermissions])))
    } else {
      const hrmsFeatures = HRMS_FEATURES.filter(f => f !== 'hrms') as CRMFeature[]
      const hrmsPermissions = getAvailablePermissions().filter(p => {
        const feat = getRequiredFeatureForPermission(p)
        return feat && hrmsFeatures.includes(feat)
      })
      setSelectedFeatures(prev => Array.from(new Set([...prev.filter(f => !f.startsWith('hrms_')), ...hrmsFeatures])))
      setSelectedPermissions(prev => Array.from(new Set([...prev.filter(p => {
        const feat = getRequiredFeatureForPermission(p)
        return !feat || !hrmsFeatures.includes(feat)
      }), ...hrmsPermissions])))
    }
  }

  const handleClearFeatures = () => {
    if (activeFeatureTab === 'crm') {
      const crmFeatures = CRM_FEATURES
      setSelectedFeatures(prev => prev.filter(f => !crmFeatures.includes(f)))
      setSelectedPermissions(prev => prev.filter(p => {
        const feat = getRequiredFeatureForPermission(p)
        return !feat || !crmFeatures.includes(feat)
      }))
    } else {
      const hrmsFeatures = HRMS_FEATURES.filter(f => f !== 'hrms') as CRMFeature[]
      setSelectedFeatures(prev => prev.filter(f => !hrmsFeatures.includes(f)))
      setSelectedPermissions(prev => prev.filter(p => {
        const feat = getRequiredFeatureForPermission(p)
        return !feat || !hrmsFeatures.includes(feat)
      }))
    }
  }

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
      const resolvedFeatures = getEffectiveFeatures()
      const resolvedPermissions = stripPermissionsForFeatures(
        selectedPermissions,
        resolvedFeatures
      )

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
            className="mb-0"
          />
        )}

        {/* Access Configuration: Features & Permissions */}
        <div className="flex border-b border-gray-200 mb-6 bg-background-secondary p-1.5 rounded-lg shadow-sm border border-gray-200">
          <button
            type="button"
            onClick={() => setActiveFeatureTab('crm')}
            className={`flex-1 py-2.5 px-4 font-semibold text-sm rounded-md transition-all duration-200 flex items-center justify-center gap-2 ${
              activeFeatureTab === 'crm'
                ? 'bg-primary text-white shadow-md'
                : 'text-neutral-600 hover:bg-gray-100'
            }`}
          >
            <i className="fas fa-tasks text-base"></i>
            CRM Features &amp; Permissions
          </button>
          <button
            type="button"
            onClick={() => setActiveFeatureTab('hrms')}
            className={`flex-1 py-2.5 px-4 font-semibold text-sm rounded-md transition-all duration-200 flex items-center justify-center gap-2 ${
              activeFeatureTab === 'hrms'
                ? 'bg-primary text-white shadow-md'
                : 'text-neutral-600 hover:bg-gray-100'
            }`}
          >
            <i className="fas fa-user-tie text-base"></i>
            HRMS Features &amp; Permissions
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Module Features Card (Left Column) */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-gray-200">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-cubes w-5 h-5 mr-2 text-neutral-600"></i>
                Module Features &amp; Page Access
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllFeatures}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  Select All
                </button>
                <span className="text-gray-300">|</span>
                <button
                  type="button"
                  onClick={handleClearFeatures}
                  className="text-xs font-bold text-gray-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2">
              {(activeFeatureTab === 'crm' ? CRM_FEATURES : HRMS_FEATURES.filter(f => f !== 'hrms')).map((feature) => {
                const isChecked = selectedFeatures.includes(feature)
                const isExpanded = expandedFeatures.includes(feature)
                const iconClass = FEATURE_ICONS[feature] || 'fas fa-cog'
                const description = FEATURE_DESCRIPTIONS[feature] || ''
                const pages = FEATURE_PAGES[feature] || []

                return (
                  <div
                    key={feature}
                    className={`rounded-lg border transition-all duration-200 bg-white ${isChecked ? 'border-primary' : 'border-gray-200'
                      }`}
                  >
                    {/* Header Row */}
                    <div
                      onClick={() => handleFeatureToggle(feature)}
                      className="flex items-start justify-between p-3 cursor-pointer rounded-t-lg transition-colors hover:bg-gray-50"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-5 h-5 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors ${isChecked ? 'bg-primary border-primary text-white' : 'border-gray-300 bg-white'
                            }`}
                        >
                          {isChecked && <i className="fas fa-check text-[10px]"></i>}
                        </div>
                        <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-neutral-600 flex-shrink-0">
                          <i className={iconClass}></i>
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-neutral-800 capitalize">
                            {feature.replace(/_/g, ' ')}
                          </div>
                          <div className="text-xs text-neutral-500 mt-0.5">{description}</div>
                        </div>
                      </div>

                      {/* Expand/Collapse Caret */}
                      {pages.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => toggleFeatureExpand(feature, e)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 text-neutral-500 transition-colors"
                          title={isExpanded ? "Collapse pages" : "Expand pages"}
                        >
                          <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'} text-xs`}></i>
                        </button>
                      )}
                    </div>

                    {/* Collapsible Content */}
                    {isExpanded && pages.length > 0 && (
                      <div className="border-t border-gray-100 p-4 bg-gray-50 rounded-b-lg space-y-2.5">
                        <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                          Page Access
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {pages.map((page) => {
                            const isPageChecked = page.checked(selectedPermissions)
                            const isPageDisabled = page.disabled ? page.disabled(selectedPermissions) : false
                            return (
                              <label
                                key={page.id}
                                onClick={(e) => {
                                  if (isPageDisabled) {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    return
                                  }
                                  e.stopPropagation()
                                }} // Prevent triggering parent toggle
                                className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all ${isPageChecked
                                    ? 'bg-white border-primary/30 shadow-sm font-semibold text-neutral-800'
                                    : 'bg-white/50 border-gray-200 hover:bg-white hover:border-gray-300'
                                  } ${isPageDisabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isPageChecked}
                                  disabled={isPageDisabled}
                                  onChange={(e) => handlePageCheckboxToggle(feature, page.id, e.target.checked)}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div>
                                  <div className="font-semibold text-neutral-700">{page.label}</div>
                                </div>
                              </label>
                            )
                          })}
                        </div>

                        {feature === 'team_management' && (
                          <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
                            <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                              Action Access
                            </div>
                            
                            <div className="space-y-2.5">
                              <label
                                className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                  (selectedPermissions.includes('add_managers') ||
                                   selectedPermissions.includes('add_agents') ||
                                   selectedPermissions.includes('create_employees'))
                                    ? 'border-primary/30 shadow-sm font-semibold text-neutral-800'
                                    : 'border-gray-200 hover:border-gray-300'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={
                                      selectedPermissions.includes('add_managers') ||
                                      selectedPermissions.includes('add_agents') ||
                                      selectedPermissions.includes('create_employees')
                                    }
                                    onChange={(e) => {
                                      const checked = e.target.checked
                                      if (checked) {
                                        setSelectedPermissions(prev => Array.from(new Set([
                                          ...prev,
                                          'add_managers',
                                          'add_agents',
                                          'create_employees'
                                        ])))
                                      } else {
                                        setSelectedPermissions(prev => prev.filter(p =>
                                          p !== 'add_managers' &&
                                          p !== 'add_agents' &&
                                          p !== 'create_employees'
                                        ))
                                      }
                                    }}
                                    className="rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                  />
                                  <div className="font-semibold text-neutral-700">Add User Button</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setIsAddUserSubOpen(!isAddUserSubOpen)
                                  }}
                                  className="w-6 h-6 rounded flex items-center justify-center hover:bg-gray-100 text-neutral-500 transition-colors"
                                >
                                  <i className={`fas fa-chevron-${isAddUserSubOpen ? 'up' : 'down'} text-[10px]`}></i>
                                </button>
                              </label>

                              {isAddUserSubOpen && (
                                <div className="pl-6 space-y-2">
                                  <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1">
                                    Allowed Designations
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    <label
                                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                        selectedPermissions.includes('add_managers')
                                          ? 'border-primary/20 shadow-sm bg-primary/5 font-semibold text-neutral-800'
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedPermissions.includes('add_managers')}
                                        onChange={(e) => {
                                          const checked = e.target.checked
                                          if (checked) {
                                            setSelectedPermissions(prev => Array.from(new Set([...prev, 'add_managers'])))
                                          } else {
                                            setSelectedPermissions(prev => prev.filter(p => p !== 'add_managers'))
                                          }
                                        }}
                                        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                      />
                                      <div>
                                        <div className="font-semibold text-neutral-700">Manager</div>
                                      </div>
                                    </label>

                                    <label
                                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                        selectedPermissions.includes('add_agents')
                                          ? 'border-primary/20 shadow-sm bg-primary/5 font-semibold text-neutral-800'
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedPermissions.includes('add_agents')}
                                        onChange={(e) => {
                                          const checked = e.target.checked
                                          if (checked) {
                                            setSelectedPermissions(prev => Array.from(new Set([...prev, 'add_agents'])))
                                          } else {
                                            setSelectedPermissions(prev => prev.filter(p => p !== 'add_agents'))
                                          }
                                        }}
                                        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                      />
                                      <div>
                                        <div className="font-semibold text-neutral-700">Agent</div>
                                      </div>
                                    </label>

                                    <label
                                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                        selectedPermissions.includes('create_employees')
                                          ? 'border-primary/20 shadow-sm bg-primary/5 font-semibold text-neutral-800'
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedPermissions.includes('create_employees')}
                                        onChange={(e) => {
                                          const checked = e.target.checked
                                          if (checked) {
                                            setSelectedPermissions(prev => Array.from(new Set([...prev, 'create_employees'])))
                                          } else {
                                            setSelectedPermissions(prev => prev.filter(p => p !== 'create_employees'))
                                          }
                                        }}
                                        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                      />
                                      <div>
                                        <div className="font-semibold text-neutral-700">HR</div>
                                      </div>
                                    </label>

                                    <label
                                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                        selectedPermissions.includes('create_employees')
                                          ? 'border-primary/20 shadow-sm bg-primary/5 font-semibold text-neutral-800'
                                          : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={selectedPermissions.includes('create_employees')}
                                        onChange={(e) => {
                                          const checked = e.target.checked
                                          if (checked) {
                                            setSelectedPermissions(prev => Array.from(new Set([...prev, 'create_employees'])))
                                          } else {
                                            setSelectedPermissions(prev => prev.filter(p => p !== 'create_employees'))
                                          }
                                        }}
                                        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                      />
                                      <div>
                                        <div className="font-semibold text-neutral-700">Other</div>
                                      </div>
                                    </label>
                                  </div>
                                </div>
                              )}

                              <label
                                className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                  selectedPermissions.includes('access_team_sessions')
                                    ? 'border-primary/30 shadow-sm font-semibold text-neutral-800'
                                    : 'border-gray-200 hover:border-gray-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedPermissions.includes('access_team_sessions')}
                                  onChange={(e) => {
                                    const checked = e.target.checked
                                    if (checked) {
                                      setSelectedPermissions((prev) =>
                                        Array.from(new Set([...prev, 'access_team_sessions']))
                                      )
                                    } else {
                                      setSelectedPermissions((prev) =>
                                        prev.filter(
                                          (p) => p !== 'access_team_sessions' && p !== 'revoke_team_sessions'
                                        )
                                      )
                                    }
                                  }}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                />
                                <div>
                                  <div className="font-semibold text-neutral-700">Active Sessions</div>
                                  <div className="text-[11px] text-neutral-500 mt-0.5 font-normal">
                                    View login sessions for yourself and users in your visible team (subtree + delegated visibility grants).
                                  </div>
                                </div>
                              </label>

                              <label
                                className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs transition-all bg-white ${
                                  !selectedPermissions.includes('access_team_sessions')
                                    ? 'opacity-50 cursor-not-allowed border-gray-100'
                                    : selectedPermissions.includes('revoke_team_sessions')
                                      ? 'border-primary/30 shadow-sm font-semibold text-neutral-800 cursor-pointer'
                                      : 'border-gray-200 hover:border-gray-300 cursor-pointer'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedPermissions.includes('revoke_team_sessions')}
                                  disabled={!selectedPermissions.includes('access_team_sessions')}
                                  onChange={(e) => {
                                    const checked = e.target.checked
                                    if (checked) {
                                      setSelectedPermissions((prev) =>
                                        Array.from(new Set([...prev, 'revoke_team_sessions']))
                                      )
                                    } else {
                                      setSelectedPermissions((prev) =>
                                        prev.filter((p) => p !== 'revoke_team_sessions')
                                      )
                                    }
                                  }}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div>
                                  <div className="font-semibold text-neutral-700">Revoke Team Sessions</div>
                                  <div className="text-[11px] text-neutral-500 mt-0.5 font-normal">
                                    Allow signing out active sessions for users in the visible team scope.
                                  </div>
                                </div>
                              </label>

                              <label
                                className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                  selectedPermissions.includes('access_performance_reports')
                                    ? 'border-primary/30 shadow-sm font-semibold text-neutral-800'
                                    : 'border-gray-200 hover:border-gray-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedPermissions.includes('access_performance_reports')}
                                  onChange={(e) => {
                                    const checked = e.target.checked
                                    if (checked) {
                                      setSelectedPermissions((prev) =>
                                        Array.from(new Set([...prev, 'access_performance_reports']))
                                      )
                                    } else {
                                      setSelectedPermissions((prev) =>
                                        prev.filter((p) => p !== 'access_performance_reports')
                                      )
                                    }
                                  }}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                                />
                                <div>
                                  <div className="font-semibold text-neutral-700">Performance Reports</div>
                                  <div className="text-[11px] text-neutral-500 mt-0.5 font-normal">
                                    View performance and activity reports for yourself and users in your visible team.
                                  </div>
                                </div>
                              </label>
                            </div>
                          </div>
                        )}
                        {/* Allowed Lead Statuses Section inside Leads feature box */}
                        {feature === 'leads' && orgStatuses.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
                            {(() => {
                              const isEditLeadStatusEnabled = selectedPermissions.includes('edit_lead_status')
                              return (
                                <>
                                  <div className="flex items-center justify-between mb-2">
                                    <div className={`text-xs font-bold uppercase tracking-wider ${
                                      isEditLeadStatusEnabled ? 'text-neutral-400' : 'text-neutral-300'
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
                                </>
                              )
                            })()}
                          </div>
                        )}

                        {/* Assign Projects Section inside Units feature box */}
                        {feature === 'units' && (
                          <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()}>
                            <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                              Action Access
                            </div>
                            <label
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs transition-all bg-white ${
                                selectedPermissions.includes('access_inventory_dashboard')
                                  ? 'border-primary/30 shadow-sm font-semibold text-neutral-800'
                                  : 'border-gray-200 hover:border-gray-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selectedPermissions.includes('access_inventory_dashboard')}
                                onChange={(e) => {
                                  const checked = e.target.checked
                                  if (checked) {
                                    setSelectedPermissions((prev) =>
                                      Array.from(new Set([...prev, 'access_inventory_dashboard']))
                                    )
                                  } else {
                                    setSelectedPermissions((prev) =>
                                      prev.filter((p) => p !== 'access_inventory_dashboard')
                                    )
                                  }
                                }}
                                className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0 cursor-pointer"
                              />
                              <div>
                                <div className="font-semibold text-neutral-700">Inventory Dashboard</div>
                                <div className="text-[11px] text-neutral-500 mt-0.5 font-normal">
                                  View inventory analytics and status trends for projects assigned to this user.
                                </div>
                              </div>
                            </label>
                          </div>
                        )}

                        {feature === 'units' && projects.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-gray-200" onClick={(e) => e.stopPropagation()} ref={projDropdownRef}>
                            <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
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
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Permissions Overrides Card (Right Column) */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-gray-200">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
              <i className="fas fa-key w-5 h-5 mr-2 text-neutral-600"></i>
              Permissions Overrides
            </h2>
            <div className="space-y-6 max-h-[600px] overflow-y-auto pr-2">
              {activeFeatureTab === 'crm' ? (
                <>
                  {/* Core Permissions Section */}
                  {visibleCorePermissions.length > 0 && (
                    <div className="border border-gray-100 rounded-lg p-2 bg-gray-50/50">
                      <div
                        onClick={() => setCoreExpanded(!coreExpanded)}
                        className="flex items-center justify-between cursor-pointer py-1.5 hover:bg-gray-100 rounded-md px-2 transition-colors mb-2"
                      >
                        <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider flex items-center">
                          <i className="fas fa-shield-alt mr-1.5"></i> Core Permissions ({visibleCorePermissions.length})
                        </h3>
                        <i className={`fas fa-chevron-${coreExpanded ? 'up' : 'down'} text-xs text-neutral-400`}></i>
                      </div>
                      {coreExpanded && (
                        <div className="grid grid-cols-1 gap-2.5 mt-2">
                          {visibleCorePermissions.map((perm) => {
                            const isChecked = selectedPermissions.includes(perm)
                            const desc = PERMISSION_DESCRIPTIONS[perm] || perm
                            return (
                              <label
                                key={perm}
                                className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleSubPermissionToggle(getRequiredFeatureForPermission(perm) || 'team_management', perm)}
                                  className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                />
                                <div>
                                  <div className="font-semibold text-neutral-700 capitalize">
                                    {perm.replace(/_/g, ' ')}
                                  </div>
                                  <div className="text-neutral-500 mt-0.5">{desc}</div>
                                </div>
                              </label>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* CRM Permissions — grouped by feature module */}
                  {visibleCrmPermissions.length > 0 && (() => {
                    const PAGE_LEVEL_PERMS = new Set<OrganizationPermission>([
                      'access_leads', 'access_leads_readonly', 'export_leads',
                      'access_deals', 'access_won_deals', 'access_lost_deals', 'access_reopen_requests',
                      'access_open_tasks', 'access_closed_tasks', 'access_task_performance',
                      'access_call_history', 'access_caller_desk', 'access_live_calls',
                      'manage_assignment_rules',
                      'module_access_inventory', 'can_see_overdue_price',
                      'module_access_team',
                      'access_whatsapp', 'access_google_ads',
                    ])

                    const crmFeatureGroups: Array<{ key: string; label: string; icon: string; perms: OrganizationPermission[] }> = [
                      {
                        key: 'leads',
                        label: 'Leads',
                        icon: 'fas fa-user-tag',
                        perms: [
                          'module_access_leads', 'access_lead_profile',
                          'delete_lead_btn',
                          'access_agent_filter_leads'
                        ] as OrganizationPermission[]
                      },
                      {
                        key: 'deals',
                        label: 'Deals',
                        icon: 'fas fa-handshake',
                        perms: [
                          'module_access_deals', 'export_deals', 'access_agent_filter_deals'
                        ] as OrganizationPermission[]
                      },
                      {
                        key: 'tasks',
                        label: 'Tasks & Activities',
                        icon: 'fas fa-tasks',
                        perms: [
                          'module_access_tasks', 'create_task', 'export_tasks', 'access_agent_filter_tasks'
                        ] as OrganizationPermission[]
                      },
                      {
                        key: 'calling',
                        label: 'Calling',
                        icon: 'fas fa-phone-alt',
                        perms: [
                          'module_access_calls', 'export_calls', 'access_agent_filter', 'access_agent_filter_calls'
                        ] as OrganizationPermission[]
                      },
                      {
                        key: 'units',
                        label: 'Units / Inventory',
                        icon: 'fas fa-warehouse',
                        perms: [
                          'can_export_units',
                          'view_only_added_units',
                          'view_unit_timeline',
                          'view_plot_available', 'view_tooltip_available', 'edit_unit_available', 'edit_timeline_available',
                          'view_plot_hold', 'view_tooltip_hold', 'edit_unit_hold', 'edit_timeline_hold',
                          'view_plot_strong_hold', 'view_tooltip_strong_hold', 'edit_unit_strong_hold', 'edit_timeline_strong_hold',
                          'view_plot_sold', 'view_tooltip_sold', 'edit_unit_sold', 'edit_timeline_sold',
                          'view_plot_registry', 'view_tooltip_registry', 'edit_unit_registry', 'edit_timeline_registry',
                          'view_plot_resell', 'view_tooltip_resell', 'edit_unit_resell', 'edit_timeline_resell'
                        ] as OrganizationPermission[]
                      },
                    ].filter((group) => !group.perms.every((p) => PAGE_LEVEL_PERMS.has(p)))

                    return crmFeatureGroups.map(({ key, label, icon, perms }) => {
                      const groupPerms = perms.filter((p) => visibleCrmPermissions.includes(p))
                      if (groupPerms.length === 0) return null

                      const isOpen = !!crmGroupExpanded[key]
                      const checkedCount = groupPerms.filter((p) => selectedPermissions.includes(p)).length

                      return (
                        <div key={key} className="border border-gray-100 rounded-lg p-2 bg-gray-50/50">
                          <div
                            onClick={() => toggleCrmGroup(key)}
                            className="flex items-center justify-between cursor-pointer py-1.5 hover:bg-gray-100 rounded-md px-2 transition-colors"
                          >
                            <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider flex items-center">
                              <i className={`${icon} mr-1.5`}></i>
                              {label}
                              <span className="ml-1.5 font-normal normal-case text-neutral-400">({checkedCount}/{groupPerms.length})</span>
                            </h3>
                            <i className={`fas fa-chevron-${isOpen ? 'up' : 'down'} text-xs text-neutral-400`}></i>
                          </div>
                          {isOpen && (
                            <div className="grid grid-cols-1 gap-2.5 mt-2">
                              {key === 'units' ? (
                                <>
                                  {groupPerms.includes('can_export_units' as OrganizationPermission) && (() => {
                                    const isChecked = selectedPermissions.includes('can_export_units' as OrganizationPermission)
                                    const desc = PERMISSION_DESCRIPTIONS['can_export_units' as OrganizationPermission] || 'Allow exporting unit details to Excel'
                                    return (
                                      <label
                                        className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'}`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => handleSubPermissionToggle('units', 'can_export_units' as OrganizationPermission)}
                                          className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                        />
                                        <div>
                                          <div className="font-semibold text-neutral-700 capitalize">
                                            Export Units
                                          </div>
                                          <div className="text-neutral-500 mt-0.5">{desc}</div>
                                        </div>
                                      </label>
                                    )
                                  })()}

                                  {groupPerms.includes('view_only_added_units' as OrganizationPermission) && (() => {
                                    const isChecked = selectedPermissions.includes('view_only_added_units' as OrganizationPermission)
                                    const desc = PERMISSION_DESCRIPTIONS['view_only_added_units' as OrganizationPermission] || 'Only view added unit boxes'
                                    return (
                                      <label
                                        className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'}`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => handleSubPermissionToggle('units', 'view_only_added_units' as OrganizationPermission)}
                                          className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                        />
                                        <div>
                                          <div className="font-semibold text-neutral-700 capitalize">
                                            Only View Added Unit Boxes
                                          </div>
                                          <div className="text-neutral-500 mt-0.5">{desc}</div>
                                        </div>
                                      </label>
                                    )
                                  })()}

                                  {groupPerms.includes('view_unit_timeline' as OrganizationPermission) && (() => {
                                    const isChecked = selectedPermissions.includes('view_unit_timeline' as OrganizationPermission)
                                    const desc = PERMISSION_DESCRIPTIONS['view_unit_timeline' as OrganizationPermission] || 'Allow viewing unit history and timeline events'
                                    return (
                                      <label
                                        className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'}`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => handleSubPermissionToggle('units', 'view_unit_timeline' as OrganizationPermission)}
                                          className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                        />
                                        <div>
                                          <div className="font-semibold text-neutral-700 capitalize">
                                            View Unit Timeline
                                          </div>
                                          <div className="text-neutral-500 mt-0.5">{desc}</div>
                                        </div>
                                      </label>
                                    )
                                  })()}

                                  {[
                                    { key: 'available', label: 'Available Status', colorClass: 'text-success' },
                                    { key: 'hold', label: 'On Hold Status', colorClass: 'text-warning' },
                                    { key: 'strong_hold', label: 'Strong Hold Status', colorClass: 'text-error' },
                                    { key: 'sold', label: 'Booked (Sold) Status', colorClass: 'text-primary' },
                                    { key: 'registry', label: 'Registered (Registry) Status', colorClass: 'text-neutral-500' },
                                    { key: 'resell', label: 'Resell Status', colorClass: 'text-info' }
                                  ].map((status) => {
                                    const statusExpanded = !!expandedStatus[status.key]
                                    const statusPerms = [
                                      `view_plot_${status.key}`,
                                      `view_tooltip_${status.key}`,
                                      `edit_unit_${status.key}`,
                                      `edit_timeline_${status.key}`
                                    ] as OrganizationPermission[]

                                    const checkedCount = statusPerms.filter((p) => selectedPermissions.includes(p)).length

                                    return (
                                      <div key={status.key} className="border border-gray-200 rounded-lg bg-white overflow-hidden shadow-sm">
                                        <div
                                          onClick={(e) => toggleStatusExpand(status.key, e)}
                                          className="flex items-center justify-between cursor-pointer py-2 px-3 hover:bg-gray-50 transition-colors border-b border-gray-100"
                                        >
                                          <div className="flex items-center gap-2">
                                            <i className={`fas fa-circle text-[10px] ${status.colorClass}`}></i>
                                            <span className="text-xs font-bold text-neutral-700">
                                              {status.label}
                                            </span>
                                            <span className="text-[10px] text-neutral-400 font-normal">
                                              ({checkedCount}/4 selected)
                                            </span>
                                          </div>
                                          <i className={`fas fa-chevron-${statusExpanded ? 'up' : 'down'} text-xs text-neutral-400`}></i>
                                        </div>

                                        {statusExpanded && (
                                          <div className="p-3 bg-gray-50/50 space-y-2">
                                            {statusPerms.map((perm) => {
                                              const isChecked = selectedPermissions.includes(perm)
                                              const desc = PERMISSION_DESCRIPTIONS[perm] || perm
                                              
                                              let permLabel = ''
                                              if (perm.startsWith('view_plot_')) permLabel = 'View Unit Block Only'
                                              else if (perm.startsWith('view_tooltip_')) permLabel = 'View Tooltip / Details'
                                              else if (perm.startsWith('edit_unit_')) permLabel = 'Edit Unit Details'
                                              else if (perm.startsWith('edit_timeline_')) permLabel = 'Edit Timeline'

                                              return (
                                                <label
                                                  key={perm}
                                                  className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'}`}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={() => handleSubPermissionToggle('units', perm)}
                                                    className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                                  />
                                                  <div>
                                                    <div className="font-semibold text-neutral-700">
                                                      {permLabel}
                                                    </div>
                                                    <div className="text-neutral-500 mt-0.5">{desc}</div>
                                                  </div>
                                                </label>
                                              )
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                                </>
                              ) : (
                                groupPerms.map((perm) => {
                                  const isChecked = selectedPermissions.includes(perm)
                                  const desc = PERMISSION_DESCRIPTIONS[perm] || perm
                                  return (
                                    <label
                                      key={perm}
                                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'
                                        }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => handleSubPermissionToggle(getRequiredFeatureForPermission(perm) || 'leads', perm)}
                                        className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                      />
                                      <div>
                                        <div className="font-semibold text-neutral-700 capitalize">
                                          {perm.replace(/_/g, ' ')}
                                        </div>
                                        <div className="text-neutral-500 mt-0.5">{desc}</div>
                                      </div>
                                    </label>
                                  )
                                })
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })
                  })()}
                </>
              ) : (
                <>
                  {/* HRMS Permissions — grouped by sub-feature */}
                  {(() => {
                    const hrmsFeatureGroups: Array<{ key: string; label: string; icon: string; perms: OrganizationPermission[] }> = [
                      {
                        key: 'hrms_employees',
                        label: 'Employees Management',
                        icon: 'fas fa-id-card',
                        perms: [
                          'edit_employees',
                          'delete_employees',
                          'edit_profile',
                          'status_change',
                          'reporting_manager',
                          'working_shift',
                          'working_days',
                          'change_team_password'
                        ]
                      },
                      {
                        key: 'hrms_attendance',
                        label: 'Attendance & Schedule',
                        icon: 'fas fa-calendar-check',
                        perms: [
                          'configure_biometric',
                          'view_previous_month_attendance'
                        ]
                      },
                      {
                        key: 'hrms_leaves',
                        label: 'Leaves Management',
                        icon: 'fas fa-envelope-open-text',
                        perms: [
                          'approve_leaves',
                          'receive_leave',
                          'accept_leave_request'
                        ]
                      },
                      {
                        key: 'hrms_documents',
                        label: 'Documents',
                        icon: 'fas fa-folder-open',
                        perms: [
                          'delete_document_btn'
                        ]
                      },
                      {
                        key: 'hrms_departments',
                        label: 'Departments',
                        icon: 'fas fa-sitemap',
                        perms: [
                          'create_department_btn'
                        ]
                      },
                      {
                        key: 'hrms_payroll',
                        label: 'Payroll Config & Overrides',
                        icon: 'fas fa-calculator',
                        perms: [
                          'configure_payroll',
                          'view_payroll',
                          'generate_payroll',
                          'approve_payroll_org',
                          'approve_payroll_admin'
                        ]
                      }
                    ]

                    return hrmsFeatureGroups.map(({ key, label, icon, perms }) => {
                      const groupPerms = perms.filter((p) => visibleHrmsPermissions.includes(p))
                      if (groupPerms.length === 0) return null

                      const isOpen = !!crmGroupExpanded[key]
                      const checkedCount = groupPerms.filter((p) => selectedPermissions.includes(p)).length

                      return (
                        <div key={key} className="border border-gray-100 rounded-lg p-2 bg-gray-50/50">
                          <div
                            onClick={() => toggleCrmGroup(key)}
                            className="flex items-center justify-between cursor-pointer py-1.5 hover:bg-gray-100 rounded-md px-2 transition-colors"
                          >
                            <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider flex items-center">
                              <i className={`${icon} mr-1.5`}></i>
                              {label}
                              <span className="ml-1.5 font-normal normal-case text-neutral-400">({checkedCount}/{groupPerms.length})</span>
                            </h3>
                            <i className={`fas fa-chevron-${isOpen ? 'up' : 'down'} text-xs text-neutral-400`}></i>
                          </div>
                          {isOpen && (
                            <div className="grid grid-cols-1 gap-2.5 mt-2">
                              {groupPerms.map((perm) => {
                                const isChecked = selectedPermissions.includes(perm)
                                const desc = PERMISSION_DESCRIPTIONS[perm] || perm
                                return (
                                  <label
                                    key={perm}
                                    className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer text-xs transition-all bg-white ${isChecked ? 'border-primary/30 shadow-sm bg-primary/5 font-semibold text-neutral-800' : 'border-gray-200 hover:border-gray-300'
                                      }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => handleSubPermissionToggle(getRequiredFeatureForPermission(perm) || 'hrms_employees', perm)}
                                      className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                                    />
                                    <div>
                                      <div className="font-semibold text-neutral-700 capitalize">
                                        {perm.replace(/_/g, ' ')}
                                      </div>
                                      <div className="text-neutral-500 mt-0.5">{desc}</div>
                                    </div>
                                  </label>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })
                  })()}
                </>
              )}
            </div>
          </div>
        </div>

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

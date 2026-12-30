import type { AuthContext } from './types.js';
import { isPartnerAccountClass } from './accountClass.js';
import { PERMISSION_TO_FEATURE } from './roleEntitlementDefaults.js';

function checkFeatureMatching(features: string[], feature: string): boolean {
  if (features.includes(feature)) {
    return true;
  }
  if (feature.startsWith('hrms_') && features.includes('hrms')) {
    return true;
  }
  if (feature === 'hrms' && (features.includes('hrms') || features.some(f => f.startsWith('hrms_')))) {
    return true;
  }
  if (features.includes('personal_hrms')) {
    if (
      feature === 'hrms' ||
      feature === 'hrms_employees' ||
      feature === 'hrms_attendance' ||
      feature === 'hrms_leaves' ||
      feature === 'hrms_performance' ||
      feature === 'hrms_tasks'
    ) {
      return true;
    }
  }
  return false;
}

/**
 * These hide units instead of giving access, so an administrator never has them.
 * Mirrors ADMINISTRATOR_EXCLUDED in Client/src/shared/utils/permissions.ts.
 */
const ADMINISTRATOR_EXCLUDED = new Set([
  'view_only_added_units',
  'view_own_held_units',
  'view_own_strong_held_units',
  'view_own_booked_units',
]);

/**
 * Server-side mirror of Client/src/utils/permissions.ts effective permission checks.
 * Used for parity validation and legacy_only enforcement paths.
 */
export class LegacyPermissionEvaluator {
  static hasLegacyPermission(ctx: AuthContext, legacyPermission: string): boolean {
    const role = ctx.legacyRole;
    const permissions = ctx.permissions ?? [];

    if (isPartnerAccountClass(ctx.accountClass)) {
      return permissions.includes(legacyPermission);
    }

    if (role === 'administrator') {
      return !ADMINISTRATOR_EXCLUDED.has(legacyPermission);
    }

    if (ctx.blockedPermissions?.includes(legacyPermission)) {
      return false;
    }

    if (role === 'organization' || role === 'hr') {
      return permissions.includes(legacyPermission);
    }

    if (role === 'manager' || role === 'agent' || role === 'other') {
      const hasPerm = permissions.includes(legacyPermission);
      if (!hasPerm) {
        return false;
      }

      if (ctx.features && ctx.features.length > 0) {
        const requiredFeature = legacyPermissionToFeature(legacyPermission);
        if (requiredFeature && !checkFeatureMatching(ctx.features, requiredFeature)) {
          return false;
        }
      }

      return true;
    }

    return permissions.includes(legacyPermission);
  }

  static hasLegacyPermissionSyncAdmin(ctx: AuthContext, legacyPermission: string): boolean {
    const role = ctx.legacyRole;

    if (role === 'organization') {
      if (legacyPermission === 'view_only_added_units' || ctx.blockedPermissions?.includes(legacyPermission)) {
        return false;
      }
      if (
        legacyPermission === 'assign_leads_to_organization' ||
        legacyPermission === 'access_live_calls' ||
        legacyPermission === 'delete_lead_btn'
      ) {
        return (ctx.permissions ?? []).includes(legacyPermission);
      }
      if (ctx.features && ctx.features.length > 0) {
        const feature = legacyPermissionToFeature(legacyPermission);
        // Owners had units without being given them, until an administrator set their access.
        if (feature && (feature !== 'units' || ctx.blockedPermissions)) {
          return checkFeatureMatching(ctx.features, feature);
        }
      }
      return true;
    }

    return this.hasLegacyPermission(ctx, legacyPermission);
  }
}

/** Modules sold on their own. Their permissions are listed once, in `PERMISSION_TO_FEATURE`. */
const SEPARATE_MODULES = new Set(['hospital', 'factory']);

function legacyPermissionToFeature(legacyPermission: string): string | null {
  const module = PERMISSION_TO_FEATURE[legacyPermission];
  if (module && SEPARATE_MODULES.has(module)) return module;

  const map: Record<string, string> = {
    access_leads: 'leads',
    assign_lead: 'leads',
    assign_leads_to_organization: 'leads',
    access_leads_readonly: 'leads',
    access_lead_profile: 'leads',
    delete_lead_btn: 'leads',
    export_leads: 'leads',
    access_deals: 'deals',
    access_won_deals: 'deals',
    access_lost_deals: 'deals',
    access_reopen_requests: 'deals',
    export_deals: 'deals',
    access_open_tasks: 'tasks',
    access_closed_tasks: 'tasks',
    access_task_performance: 'tasks',
    create_task: 'tasks',
    export_tasks: 'tasks',
    access_call_history: 'calling',
    access_caller_desk: 'calling',
    access_live_calls: 'calling',
    export_calls: 'calling',
    manage_assignment_rules: 'assignment_rules',
    manage_attendance: 'hrms_attendance',
    approve_leaves: 'hrms_leaves',
    manage_performance: 'hrms_performance',
    manage_documents: 'hrms_documents',
    manage_onboarding: 'hrms_onboarding',
    manage_offboarding: 'hrms_onboarding',
    configure_payroll: 'hrms_payroll',
    manage_payroll_management: 'hrms_payroll',
    view_payroll: 'hrms_payroll',
    generate_payroll: 'hrms_payroll',
    approve_payroll_admin: 'hrms_payroll',
    approve_payroll_org: 'hrms_payroll',
    configure_biometric: 'hrms_attendance',
    manage_hr_tasks: 'hrms_tasks',
    manage_departments: 'hrms_departments',
    edit_profile: 'hrms_employees',
    status_change: 'hrms_employees',
    reporting_manager: 'hrms_employees',
    working_shift: 'hrms_employees',
    working_days: 'hrms_employees',
    receive_leave: 'hrms_leaves',
    accept_leave_request: 'hrms_leaves',
    delete_document_btn: 'hrms_documents',
    create_department_btn: 'hrms_departments',
    manage_unit_timeline: 'units',
    edit_unit_btn: 'units',
    only_view_available_units: 'units',
    access_units_table_view: 'units',
    access_units_grid_view: 'units',
    can_see_overdue_price: 'units',
    module_access_leads: 'leads',
    module_access_deals: 'deals',
    module_access_calls: 'calling',
    module_access_tasks: 'tasks',
    module_access_inventory: 'units',
    module_access_team: 'team_management',
    module_access_hrms: 'hrms',
    transfer_agents: 'team_management',
    add_managers: 'team_management',
    delete_managers: 'team_management',
    add_agents: 'team_management',
    delete_agents: 'team_management',
    recruitment: 'hrms_recruitment',
    view_previous_month_attendance: 'hrms_attendance',
    can_add_projects: 'units',
    can_edit_projects: 'units',
    available_for_calls: 'leads',
    edit_lead_status: 'leads',
    edit_deal_stages: 'deals',
    view_own_held_units: 'units',
    view_own_strong_held_units: 'units',
    view_own_booked_units: 'units',
    change_unit_status_via_deal_stages: 'units',
    module_access_support_tickets: 'support_tickets',
    access_support_tickets: 'support_tickets',
    create_support_ticket: 'support_tickets',
    resolve_support_ticket: 'support_tickets',
    access_all_org_agents_booked_by: 'units',
  };

  return map[legacyPermission] ?? null;
}

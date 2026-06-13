import type { AuthContext } from './types.js';
import { isPartnerAccountClass } from './accountClass.js';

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
        if (requiredFeature && !ctx.features.includes(requiredFeature)) {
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
      if (legacyPermission === 'view_only_added_units') {
        return false;
      }
      if (ctx.features && ctx.features.length > 0) {
        const feature = legacyPermissionToFeature(legacyPermission);
        if (feature && feature !== 'units') {
          return ctx.features.includes(feature);
        }
      }
      return true;
    }

    if (role === 'administrator') {
      if (ctx.features && ctx.features.length > 0) {
        const feature = legacyPermissionToFeature(legacyPermission);
        if (feature) {
          return ctx.features.includes(feature);
        }
      }
      return true;
    }

    return this.hasLegacyPermission(ctx, legacyPermission);
  }
}

function legacyPermissionToFeature(legacyPermission: string): string | null {
  const map: Record<string, string> = {
    access_leads: 'leads',
    access_leads_readonly: 'leads',
    access_lead_profile: 'leads',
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
    export_calls: 'calling',
    manage_assignment_rules: 'assignment_rules',
    manage_attendance: 'hrms',
    approve_leaves: 'hrms',
    manage_performance: 'hrms',
    manage_documents: 'hrms',
    manage_onboarding: 'hrms',
    manage_offboarding: 'hrms',
    configure_payroll: 'hrms',
    manage_payroll_management: 'hrms',
    view_payroll: 'hrms',
    generate_payroll: 'hrms',
    approve_payroll_admin: 'hrms',
    approve_payroll_org: 'hrms',
    configure_biometric: 'hrms',
    manage_hr_tasks: 'hrms',
    manage_departments: 'hrms',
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
    recruitment: 'hrms',
    view_previous_month_attendance: 'hrms',
    can_add_projects: 'units',
  };

  return map[legacyPermission] ?? null;
}

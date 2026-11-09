import type { CRMFeature, OrganizationPermission } from '@shared/types/user';
import { evaluateModuleAction } from './moduleActionMap';
import { stripPermissionsForFeatures } from './permissions';

type PermissionCheck = (permission: OrganizationPermission) => boolean;
type FeatureCheck = (feature: CRMFeature) => boolean;

/** HRMS features reachable by personal_hrms self-service users. */
export const PERSONAL_HRMS_SELF_SERVICE_FEATURES: CRMFeature[] = [
  'hrms',
  'hrms_employees',
  'hrms_attendance',
  'hrms_leaves',
  'hrms_performance',
  'hrms_tasks',
];

export function isPersonalHrmsSelfServiceFeature(feature: CRMFeature): boolean {
  return PERSONAL_HRMS_SELF_SERVICE_FEATURES.includes(feature);
}

/** CRM features that map to module.action permission gates */
const FEATURE_MODULE_MAP: Partial<Record<CRMFeature, string>> = {
  leads: 'leads',
  deals: 'deals',
  calling: 'calling',
  tasks: 'tasks',
  units: 'units',
  team_management: 'users',
  hrms: 'hrms',
  hrms_employees: 'hrms.employees',
  hrms_attendance: 'hrms.attendance',
  hrms_leaves: 'hrms.leaves',
  hrms_performance: 'hrms.performance',
  hrms_appraisal: 'hrms.performance',
  hrms_documents: 'hrms.documents',
  hrms_tasks: 'hrms.tasks',
  hrms_recruitment: 'hrms.recruitment',
  hrms_onboarding: 'hrms.onboarding',
  hrms_departments: 'hrms.departments',
  hrms_payroll: 'hrms.payroll',
  support_tickets: 'support_tickets'
};

function hasFeatureSpecificAccess(
  feature: CRMFeature,
  hasPermission: PermissionCheck
): boolean {
  switch (feature) {
    case 'assignment_rules':
      return true;
    case 'team_management':
      return (
        hasPermission('module_access_team') ||
        hasPermission('add_managers') ||
        hasPermission('add_agents') ||
        hasPermission('transfer_agents')
      );
    case 'integrations':
      return hasPermission('access_whatsapp') || hasPermission('access_google_ads');
    case 'analytics':
      return true;
    case 'live_messages':
      return true;
    case 'organizations_management':
      return true;
    default:
      return false;
  }
}

/**
 * User has the feature enabled on their profile (not org fallback when user features are set).
 */
export function hasUserFeatureEnabled(
  feature: CRMFeature,
  hasFeature: FeatureCheck
): boolean {
  return hasFeature(feature);
}

/**
 * Module sidebar / route access: feature ON + module_access_* or view permission for that module.
 */
export function canAccessFeatureModule(
  feature: CRMFeature,
  hasFeature: FeatureCheck,
  hasPermission: PermissionCheck
): boolean {
  if (
    hasFeature('personal_hrms') &&
    [
      'hrms',
      'hrms_employees',
      'hrms_attendance',
      'hrms_leaves',
      'hrms_performance',
      'hrms_tasks',
    ].includes(feature)
  ) {
    return true;
  }

  if (!hasFeature(feature)) {
    return false;
  }
  if (hasFeatureSpecificAccess(feature, hasPermission)) {
    return true;
  }
  const module = FEATURE_MODULE_MAP[feature];
  if (!module) {
    return false;
  }
  return (
    evaluateModuleAction(module, 'module', hasPermission) ||
    evaluateModuleAction(module, 'view', hasPermission)
  );
}

/**
 * Page-level view access for a feature module (e.g. leads list page).
 */
export function canViewFeatureModule(
  feature: CRMFeature,
  hasFeature: FeatureCheck,
  hasPermission: PermissionCheck
): boolean {
  if (
    hasFeature('personal_hrms') &&
    [
      'hrms',
      'hrms_employees',
      'hrms_attendance',
      'hrms_leaves',
      'hrms_performance',
      'hrms_tasks',
    ].includes(feature)
  ) {
    return true;
  }

  if (!hasFeature(feature)) {
    return false;
  }
  if (hasFeatureSpecificAccess(feature, hasPermission)) {
    return true;
  }
  const module = FEATURE_MODULE_MAP[feature];
  if (!module) {
    return false;
  }
  return evaluateModuleAction(module, 'view', hasPermission);
}

/**
 * Route guard: feature + module/view permission required; bypass keys still work.
 */
export function passesFeatureRouteGate(
  feature: CRMFeature,
  hasFeature: FeatureCheck,
  hasPermission: PermissionCheck,
  bypassPermissions: OrganizationPermission[]
): boolean {
  const hasBypass = bypassPermissions.some((p) => hasPermission(p));
  if (hasBypass) {
    return true;
  }
  return canViewFeatureModule(feature, hasFeature, hasPermission);
}

export { stripPermissionsForFeatures };

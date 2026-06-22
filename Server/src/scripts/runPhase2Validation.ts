import '../config/env.js';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { supabase } from '../config/database.js';
import { runParityValidation } from './runParityValidation.js';
import { runPhase2IntegrationTests } from './runPhase2IntegrationTests.js';
import { parseAuthMode } from '../authorization/authMode.js';
import { hasModuleActionMapping } from '../authorization/moduleActionMap.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const routesDir = join(__dirname, '..', 'routes');
const authMiddlewarePath = join(__dirname, '..', 'middleware', 'auth.ts');
const routeAuthorizersPath = join(__dirname, '..', 'authorization', 'routeAuthorizers.ts');

/** Module.action pairs referenced by routeAuthorizers — must have legacy mappings. */
const REQUIRED_MODULE_ACTIONS: Array<{ module: string; action: string }> = [
  { module: 'leads', action: 'view' },
  { module: 'leads', action: 'create' },
  { module: 'leads', action: 'update' },
  { module: 'leads', action: 'delete' },
  { module: 'leads', action: 'export' },
  { module: 'leads', action: 'assignment_rules.manage' },
  { module: 'deals', action: 'view' },
  { module: 'deals', action: 'update' },
  { module: 'deals', action: 'delete' },
  { module: 'tasks', action: 'view' },
  { module: 'calling', action: 'history.view' },
  { module: 'users', action: 'view' },
  { module: 'users', action: 'update' },
  { module: 'users', action: 'create' },
  { module: 'users', action: 'add_managers' },
  { module: 'users', action: 'add_agents' },
  { module: 'users', action: 'transfer' },
  { module: 'hrms', action: 'employees.view' },
  { module: 'hrms', action: 'attendance.manage' },
  { module: 'hrms', action: 'leaves.approve' },
  { module: 'hrms', action: 'performance.manage' },
  { module: 'hrms', action: 'documents.manage' },
  { module: 'hrms', action: 'onboarding.manage' },
  { module: 'hrms', action: 'offboarding.manage' },
  { module: 'hrms', action: 'payroll.manage' },
  { module: 'hrms', action: 'recruitment.manage' },
  { module: 'hrms', action: 'departments.manage' },
  { module: 'hrms', action: 'biometric.configure' },
  { module: 'hrms', action: 'tasks.manage' },
  { module: 'units', action: 'view' },
  { module: 'units', action: 'edit' },
  { module: 'units', action: 'timeline.manage' },
  { module: 'units', action: 'add_projects' },
  { module: 'integrations', action: 'google_ads.view' },
  { module: 'hrms', action: 'module' },
];

export interface Phase2ModuleCheck {
  module: string;
  routeFile: string;
  wired: boolean;
  hasAuthMiddleware: boolean;
}

export interface Phase2ValidationResult {
  passed: boolean;
  parity: Awaited<ReturnType<typeof runParityValidation>>;
  modules: Phase2ModuleCheck[];
  orgAuthModes: Array<{ organizationId: string; authMode: string }>;
  moduleActionCoverage: boolean;
  authorizeRoleDualAware: boolean;
  integration: Awaited<ReturnType<typeof runPhase2IntegrationTests>>;
  summary: string;
}

const PHASE2_ROUTE_SPECS: Array<{ module: string; routeFile: string }> = [
  { module: 'leads', routeFile: 'leads.ts' },
  { module: 'users', routeFile: 'users.ts' },
  { module: 'deals', routeFile: 'dealsBoard.ts' },
  { module: 'tasks', routeFile: 'task.ts' },
  { module: 'hrms-attendance', routeFile: 'attendance.ts' },
  { module: 'hrms-leaves', routeFile: 'leaves.ts' },
  { module: 'hrms-payroll', routeFile: 'payroll.ts' },
  { module: 'hrms-recruitment', routeFile: 'recruitment.ts' },
  { module: 'hrms-hr', routeFile: 'hr.ts' },
  { module: 'hrms-performance', routeFile: 'performance.ts' },
  { module: 'hrms-onboarding', routeFile: 'onboarding.ts' },
  { module: 'hrms-offboarding', routeFile: 'offboarding.ts' },
  { module: 'hrms-dashboard', routeFile: 'hrmsDashboard.ts' },
  { module: 'hrms-documents', routeFile: 'hrmsDocument.ts' },
  { module: 'hrms-tasks', routeFile: 'hrmsTask.ts' },
  { module: 'units', routeFile: 'projects.ts' },
  { module: 'unit-timeline', routeFile: 'unitTimeline.ts' },
  { module: 'unit-release', routeFile: 'unitReleaseRequest.ts' },
  { module: 'org-lead-status', routeFile: 'organizationLeadStatus.ts' },
  { module: 'quotations', routeFile: 'quotations.ts' },
  { module: 'filter-options', routeFile: 'filterOptions.ts' },
  { module: 'crm-dashboard', routeFile: 'crmDashboard.ts' },
  { module: 'biometric', routeFile: 'biometric.ts' },
  { module: 'departments', routeFile: 'departments.ts' },
  { module: 'integrations-meta', routeFile: 'metaForms.ts' },
  { module: 'integrations-facebook', routeFile: 'facebookLeadAds.ts' },
  { module: 'integrations-google', routeFile: 'googleAdsManagement.ts' },
  { module: 'assignment-rules', routeFile: 'assignmentRule.ts' },
  { module: 'calling', routeFile: 'callLogs.ts' },
  { module: 'upload', routeFile: 'upload.ts' },
  { module: 'payments', routeFile: 'payments.ts' },
  { module: 'admin-analytics', routeFile: 'adminAnalytics.ts' },
  { module: 'timeline', routeFile: 'timeline.ts' },
  { module: 'project-agents', routeFile: 'projectAgents.ts' },
  { module: 'manager-team', routeFile: 'manager.ts' },
  { module: 'deal-inventory', routeFile: 'dealInventoryRead.ts' },
  { module: 'crm-sales', routeFile: 'crmSales.ts' },
  { module: 'crm-inventory-dashboard', routeFile: 'inventoryDashboard.ts' },
  { module: 'hrms-notices', routeFile: 'notice.ts' },
  { module: 'hrms-employee-timeline', routeFile: 'employeeTimeline.ts' },
  { module: 'hrms-working-shifts', routeFile: 'workingShift.ts' },
  { module: 'hrms-working-day-plans', routeFile: 'workingDayPlan.ts' },
  { module: 'hrms-appraisal', routeFile: 'appraisal.ts' },
  { module: 'hrms-job-applications', routeFile: 'jobApplication.ts' },
  { module: 'sessions', routeFile: 'sessionManagement.ts' },
  { module: 'feedback', routeFile: 'feedback.ts' },
  { module: 'notifications', routeFile: 'userNotifications.ts' },
  { module: 'user-profile', routeFile: 'user.ts' },
];

function inspectRouteFile(routeFile: string): Phase2ModuleCheck {
  const filePath = join(routesDir, routeFile);
  if (!existsSync(filePath)) {
    return {
      module: routeFile,
      routeFile,
      wired: false,
      hasAuthMiddleware: false,
    };
  }

  const source = readFileSync(filePath, 'utf8');
  const hasAuthMiddleware =
    source.includes('extractUserFromHeaders') ||
    source.includes('authenticateJWT') ||
    source.includes('protect');

  const spec = PHASE2_ROUTE_SPECS.find((entry) => entry.routeFile === routeFile);
  const isPayments = spec?.module === 'payments';
  const wired = isPayments
    ? hasAuthMiddleware
    : source.includes('authz.') || source.includes("authorize('");

  return {
    module: spec?.module ?? routeFile,
    routeFile,
    wired,
    hasAuthMiddleware,
  };
}

function checkModuleActionCoverage(): boolean {
  return REQUIRED_MODULE_ACTIONS.every(({ module, action }) =>
    hasModuleActionMapping(module, action)
  );
}

function checkAuthorizeRoleDualAware(): boolean {
  if (!existsSync(authMiddlewarePath)) {
    return false;
  }
  const source = readFileSync(authMiddlewarePath, 'utf8');
  return (
    source.includes('shouldEnforceNewAuthorization') &&
    source.includes('alwaysEnforce')
  );
}

function checkRouteAuthorizersPresent(): boolean {
  return existsSync(routeAuthorizersPath);
}

async function loadOrgAuthModes(): Promise<Array<{ organizationId: string; authMode: string }>> {
  const { data, error } = await supabase
    .from('organizations')
    .select('id, settings');

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const settings = (row.settings as Record<string, unknown> | null) ?? {};
    return {
      organizationId: String(row.id),
      authMode: parseAuthMode(settings.auth_mode),
    };
  });
}

export async function runPhase2Validation(options?: {
  organizationId?: string;
}): Promise<Phase2ValidationResult> {
  const modules = PHASE2_ROUTE_SPECS.map((spec) => inspectRouteFile(spec.routeFile));
  const parity = await runParityValidation(
    options?.organizationId ? { organizationId: options.organizationId } : {}
  );
  const integration = await runPhase2IntegrationTests(
    options?.organizationId ? { organizationId: options.organizationId } : {}
  );
  const orgAuthModes = await loadOrgAuthModes();

  const modulesWired = modules.every((module) => module.wired && module.hasAuthMiddleware);
  const parityPassed = parity.failedUsers === 0;
  const moduleActionCoverage = checkModuleActionCoverage();
  const authorizeRoleDualAware = checkAuthorizeRoleDualAware();
  const routeAuthorizersPresent = checkRouteAuthorizersPresent();
  const dualOrBetterOrgs = orgAuthModes.filter(
    (org) => org.authMode === 'dual' || org.authMode === 'new_only'
  );

  const passed =
    modulesWired &&
    parityPassed &&
    moduleActionCoverage &&
    authorizeRoleDualAware &&
    routeAuthorizersPresent &&
    integration.passed;

  const summary = [
    `Phase 2 route wiring: ${modulesWired ? 'PASS' : 'FAIL'} (${modules.filter((m) => m.wired).length}/${modules.length} modules)`,
    `Permission parity: ${parityPassed ? 'PASS' : 'FAIL'} (${parity.passedUsers}/${parity.totalUsers} users)`,
    `Module action coverage: ${moduleActionCoverage ? 'PASS' : 'FAIL'} (${REQUIRED_MODULE_ACTIONS.length} actions)`,
    `authorizeRole dual-aware: ${authorizeRoleDualAware ? 'PASS' : 'FAIL'}`,
    integration.summary,
    `Orgs on dual/new_only: ${dualOrBetterOrgs.length}/${orgAuthModes.length}`,
  ].join(' | ');

  return {
    passed,
    parity,
    modules,
    orgAuthModes,
    moduleActionCoverage,
    authorizeRoleDualAware,
    integration,
    summary,
  };
}

const isMain = process.argv[1]?.includes('runPhase2Validation');
if (isMain) {
  const orgArg = process.argv.find((arg) => arg.startsWith('--org='));
  const organizationId = orgArg ? orgArg.split('=')[1] : undefined;

  runPhase2Validation(organizationId ? { organizationId } : {})
    .then((result) => {
      console.log('\n=== Phase 2 Validation ===\n');
      console.log(result.summary);
      console.log('\nModules:');
      for (const module of result.modules) {
        const status = module.wired && module.hasAuthMiddleware ? 'OK' : 'MISSING';
        console.log(`  [${status}] ${module.module} (${module.routeFile})`);
      }
      if (result.parity.failedUsers > 0) {
        console.log('\nParity mismatches (first 10):');
        console.log(JSON.stringify(result.parity.mismatches.slice(0, 10), null, 2));
      }
      console.log('\nOrg auth modes:');
      for (const org of result.orgAuthModes) {
        console.log(`  ${org.organizationId}: ${org.authMode}`);
      }
      process.exit(result.passed ? 0 : 1);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

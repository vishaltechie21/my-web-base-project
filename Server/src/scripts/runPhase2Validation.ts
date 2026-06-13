import '../config/env.js';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { supabase } from '../config/database.js';
import { runParityValidation } from './runParityValidation.js';
import { parseAuthMode } from '../authorization/authMode.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const routesDir = join(__dirname, '..', 'routes');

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
  const isIntegration = spec?.module.startsWith('integrations-') ?? false;
  const isPayments = spec?.module === 'payments';
  const wired = isIntegration || isPayments
    ? hasAuthMiddleware
    : source.includes('authz.') || source.includes("authorize('");

  return {
    module: spec?.module ?? routeFile,
    routeFile,
    wired,
    hasAuthMiddleware,
  };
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
  const orgAuthModes = await loadOrgAuthModes();

  const modulesWired = modules.every((module) => module.wired && module.hasAuthMiddleware);
  const parityPassed = parity.failedUsers === 0;
  const dualOrBetterOrgs = orgAuthModes.filter(
    (org) => org.authMode === 'dual' || org.authMode === 'new_only'
  );

  const passed = modulesWired && parityPassed;

  const summary = [
    `Phase 2 route wiring: ${modulesWired ? 'PASS' : 'FAIL'} (${modules.filter((m) => m.wired).length}/${modules.length} modules)`,
    `Permission parity: ${parityPassed ? 'PASS' : 'FAIL'} (${parity.passedUsers}/${parity.totalUsers} users)`,
    `Orgs on dual/new_only: ${dualOrBetterOrgs.length}/${orgAuthModes.length}`,
  ].join(' | ');

  return {
    passed,
    parity,
    modules,
    orgAuthModes,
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

import '../config/env.js';
import { supabase } from '../config/database.js';
import { loadAuthContext } from '../authorization/authContextLoader.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { isPartnerLegacyRole } from '../authorization/accountClass.js';
import { evaluateLegacyModuleAction } from '../authorization/moduleActionMap.js';
import { LegacyPermissionEvaluator } from '../authorization/LegacyPermissionEvaluator.js';

export interface IntegrationFixtureResult {
  userId: string;
  role: string;
  module: string;
  action: string;
  legacyResult: boolean;
  newResult: boolean;
  passed: boolean;
}

export interface Phase2IntegrationResult {
  passed: boolean;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  fixtures: IntegrationFixtureResult[];
  summary: string;
}

const INTEGRATION_MODULE_ACTIONS: Array<{ module: string; action: string }> = [
  { module: 'leads', action: 'view' },
  { module: 'leads', action: 'update' },
  { module: 'deals', action: 'view' },
  { module: 'deals', action: 'delete' },
  { module: 'tasks', action: 'view' },
  { module: 'units', action: 'view' },
  { module: 'units', action: 'edit' },
  { module: 'hrms', action: 'employees.view' },
  { module: 'hrms', action: 'attendance.manage' },
  { module: 'hrms', action: 'leaves.approve' },
  { module: 'users', action: 'view' },
  { module: 'calling', action: 'history.view' },
];

export async function runPhase2IntegrationTests(options?: {
  organizationId?: string;
}): Promise<Phase2IntegrationResult> {
  let query = supabase.from('users').select('id, role, organization_id');

  if (options?.organizationId) {
    query = query.eq('organization_id', options.organizationId);
  }

  const { data: users, error } = await query;
  if (error) {
    throw new Error(error.message);
  }

  const fixtures: IntegrationFixtureResult[] = [];

  for (const user of users ?? []) {
    const role = String(user.role ?? '');
    if (isPartnerLegacyRole(role)) {
      continue;
    }

    const ctx = await loadAuthContext(String(user.id), role, user.organization_id as string | null);
    if (!ctx) {
      continue;
    }

    for (const { module, action } of INTEGRATION_MODULE_ACTIONS) {
      const legacyResult = evaluateLegacyModuleAction(module, action, (perm) =>
        LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, perm)
      );

      const newResult = await AuthorizationService.can(ctx, module, action);

      fixtures.push({
        userId: String(user.id),
        role,
        module,
        action,
        legacyResult,
        newResult,
        passed: legacyResult === newResult,
      });
    }
  }

  const failedChecks = fixtures.filter((f) => !f.passed).length;
  const passedChecks = fixtures.length - failedChecks;

  return {
    passed: failedChecks === 0,
    totalChecks: fixtures.length,
    passedChecks,
    failedChecks,
    fixtures,
    summary: `Integration: ${failedChecks === 0 ? 'PASS' : 'FAIL'} (${passedChecks}/${fixtures.length} module.action checks)`,
  };
}

const isMain = process.argv[1]?.includes('runPhase2IntegrationTests');
if (isMain) {
  const orgArg = process.argv.find((arg) => arg.startsWith('--org='));
  const organizationId = orgArg ? orgArg.split('=')[1] : undefined;

  runPhase2IntegrationTests(organizationId ? { organizationId } : {})
    .then((result) => {
      console.log('\n=== Phase 2 Integration Tests ===\n');
      console.log(result.summary);
      if (result.failedChecks > 0) {
        console.log('\nFailures (first 20):');
        console.log(
          JSON.stringify(
            result.fixtures.filter((f) => !f.passed).slice(0, 20),
            null,
            2
          )
        );
      }
      process.exit(result.passed ? 0 : 1);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

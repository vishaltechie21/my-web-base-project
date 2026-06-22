/**
 * Phase 3 frontend migration validation (static checks).
 * Run: npm run validate:phase3
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const clientSrc = join(__dirname, '..');

function read(relPath) {
  const full = join(clientSrc, relPath);
  if (!existsSync(full)) {
    throw new Error(`Missing file: ${relPath}`);
  }
  return readFileSync(full, 'utf8');
}

function runChecks() {
  const results = [];
  const app = read('App.tsx');
  const authorizedRoute = read('components/layout/AuthorizedRoute.tsx');
  const moduleProvider = read('components/layout/ModuleProvider.tsx');
  const resolveHome = read('utils/resolveHomeRoute.ts');
  const roleRedirect = read('components/layout/RoleBasedRedirect.tsx');

  results.push({
    name: 'AuthorizationProvider wired',
    passed: app.includes('AuthorizationProvider'),
    detail: 'App.tsx mounts AuthorizationProvider',
  });

  results.push({
    name: 'NoAccess route',
    passed: app.includes('path="/no-access"'),
    detail: '/no-access fallback route registered',
  });

  results.push({
    name: 'Role-prefixed wildcards',
    passed:
      app.includes('path="/agent/*"') &&
      app.includes('path="/manager/*"') &&
      app.includes('path="/other/*"'),
    detail: 'Legacy bookmarks collapse via wildcard RoleBasedRedirect',
  });

  results.push({
    name: 'Duplicate /agent/dashboard routes removed',
    passed: !app.includes('path="/agent/dashboard"'),
    detail: 'Single canonical tree (no per-role dashboard duplicate)',
  });

  results.push({
    name: 'allowedRoles deprecated only',
    passed: authorizedRoute.includes('deprecated'),
    detail: 'AuthorizedRoute documents allowedRoles as deprecated (runtime ignored)',
  });

  results.push({
    name: 'AuthorizedRoute ignores allowedRoles',
    passed:
      !authorizedRoute.includes('roleAllowed') &&
      authorizedRoute.includes('deprecated'),
    detail: 'Role allow-list not enforced at runtime',
  });

  results.push({
    name: 'ModuleProvider no CRM→HRMS bounce',
    passed: !moduleProvider.includes('!crmAllowed && hrmsAllowed'),
    detail: 'CRM navigation does not force HRMS when CRM denied',
  });

  results.push({
    name: 'resolveCrmEntryRoute exists',
    passed: resolveHome.includes('export function resolveCrmEntryRoute'),
    detail: 'CRM module switch uses permission-first entry',
  });

  results.push({
    name: 'assignment_rules home candidate',
    passed: resolveHome.includes("canAccessFeatureModule('assignment_rules'"),
    detail: 'Assignment-rules-only users get CRM home',
  });

  results.push({
    name: 'RoleBasedRedirect canonical direction',
    passed:
      roleRedirect.includes('hasRolePrefix') &&
      roleRedirect.includes('toCanonicalPath'),
    detail: 'Role-prefixed URLs redirect to canonical paths',
  });

  results.push({
    name: 'HrmsModuleGuard exists',
    passed: existsSync(join(clientSrc, 'components/layout/HrmsModuleGuard.tsx')),
    detail: 'HRMS routes use permission guard',
  });

  results.push({
    name: 'HrmsModuleGuard wired on /hrms',
    passed: app.includes('HrmsModuleGuard'),
    detail: 'HRMS dashboard wrapped with HrmsModuleGuard',
  });

  results.push({
    name: 'resolveHomeRoute wired in RootRedirect',
    passed: app.includes('resolveHomeRoute'),
    detail: 'Login root uses permission-first home',
  });

  const employeeProfile = read('pages/hrms/EmployeeProfile.tsx');
  results.push({
    name: 'EmployeeProfile other-role HRMS auto-grant removed',
    passed: !employeeProfile.includes('resolved = Array.from(new Set([...resolved, ...HRMS_FEATURES]))'),
    detail: 'other role no longer forced to all HRMS features',
  });

  results.push({
    name: 'App.tsx has no allowedRoles props',
    passed: !app.includes('allowedRoles'),
    detail: 'Deprecated role allow-lists removed from route guards',
  });

  results.push({
    name: 'Canonical /team/create route',
    passed: app.includes('path="/team/create"'),
    detail: 'Add User navigation resolves to a registered route',
  });

  results.push({
    name: 'Canonical /my-team route',
    passed: app.includes('path="/my-team"'),
    detail: 'My Team uses single canonical URL',
  });

  const duplicateManagerLeads = app.includes('path="/manager/leads"');
  const duplicateAgentDashboard = app.includes('path="/agent/dashboard"');
  results.push({
    name: 'Role-prefixed duplicates collapsed',
    passed: !duplicateManagerLeads && !duplicateAgentDashboard,
    detail: 'No /manager/leads or /agent/dashboard — bookmarks use wildcards',
  });

  results.push({
    name: 'Can component exists',
    passed: existsSync(join(clientSrc, 'components/layout/Can.tsx')),
    detail: 'Page-level can(module, action) gate available',
  });

  const sidebarNav = read('components/layout/SidebarNav.tsx');
  results.push({
    name: 'SidebarNav uses getSidebarAccess',
    passed: sidebarNav.includes('getSidebarAccess'),
    detail: 'Navigation visibility is permission-first via navAccess',
  });

  return results;
}

const results = runChecks();
const failed = results.filter((r) => !r.passed);

console.log('\n=== Phase 3 Frontend Validation ===\n');
for (const r of results) {
  console.log(`${r.passed ? 'PASS' : 'FAIL'}  ${r.name}`);
  console.log(`       ${r.detail}`);
}

console.log(`\n${results.length - failed.length}/${results.length} checks passed`);

if (failed.length > 0) {
  console.error('\nPhase 3 validation FAILED');
  process.exit(1);
}

console.log('\nPhase 3 validation FULL PASS');

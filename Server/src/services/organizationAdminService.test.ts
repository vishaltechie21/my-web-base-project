import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { LegacyPermissionEvaluator } from '../authorization/LegacyPermissionEvaluator.js';
import type { AuthContext } from '../authorization/types.js';

// Set before the import: dotenv keeps values that already exist, so the test
// can never reach a real database.
process.env.SUPABASE_URL = 'http://database.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
const { OrganizationAdminService, cleanAccess } = await import('./organizationAdminService.js');

const realFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = realFetch;
});

const ORGANIZATION = { id: 'org-1', name: 'Acme', email: 'owner@acme.test', role: 'organization' };

/** Answers each read from `rows` and records every change. */
function stubDatabase(rows: Record<string, unknown[]>) {
  const changes: Array<{ table: string; method: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const table = url.pathname.split('/').pop() ?? '';
    const method = init?.method ?? 'GET';
    if (method !== 'GET') changes.push({ table, method, body: JSON.parse(String(init?.body)) });
    return new Response(JSON.stringify(method === 'GET' ? (rows[table] ?? []) : []), {
      headers: { 'content-type': 'application/json' },
    });
  };
  return changes;
}

const context = (values: Partial<AuthContext>): AuthContext => ({
  userId: 'user-1',
  userRole: 'organization',
  systemRole: null,
  accountClass: 'internal',
  organizationId: null,
  designationId: null,
  managerId: null,
  legacyRole: 'organization',
  permissions: [],
  features: [],
  isApproved: true,
  ...values,
});
const can = (ctx: AuthContext, permission: string) =>
  LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, permission);

test('an owner keeps units without the module only until its access is set', () => {
  assert.equal(can(context({ features: ['leads'], blockedPermissions: null }), 'module_access_inventory'), true);
  assert.equal(can(context({ features: ['leads'], blockedPermissions: [] }), 'module_access_inventory'), false);
  assert.equal(can(context({ features: ['units'], blockedPermissions: [] }), 'module_access_inventory'), true);
});

test('an administrator has every permission, whatever modules its own row lists', () => {
  const administrator = context({ legacyRole: 'administrator', features: ['leads'] });
  for (const permission of ['access_leads', 'manage_payroll_management', 'manage_hospital_billing', 'add_managers']) {
    assert.equal(can(administrator, permission), true, permission);
  }
  // These hide units rather than give access.
  assert.equal(can(administrator, 'view_only_added_units'), false);
  assert.equal(can(administrator, 'view_own_held_units'), false);
});

test('an owner has everything in its modules except what is blocked', () => {
  const owner = context({ features: ['leads'], blockedPermissions: ['export_leads'] });
  assert.equal(can(owner, 'access_leads'), true);
  assert.equal(can(owner, 'export_leads'), false);
  assert.equal(can(owner, 'access_deals'), false);
});

test('staff cannot use a permission blocked for their organization', () => {
  const agent = context({
    legacyRole: 'agent',
    features: ['leads'],
    permissions: ['access_leads', 'export_leads'],
    blockedPermissions: ['export_leads'],
  });
  assert.equal(can(agent, 'access_leads'), true);
  assert.equal(can(agent, 'export_leads'), false);
});

test('access keeps a permission only with its module, and never both given and blocked', () => {
  assert.deepEqual(
    cleanAccess({
      features: ['leads', 'leads'],
      permissions: ['access_leads', 'access_deals', 'export_leads'],
      blockedPermissions: ['export_leads', 'delete_lead_btn', 'export_deals'],
    }),
    { features: ['leads'], permissions: ['access_leads', 'export_leads'], blockedPermissions: ['delete_lead_btn'] }
  );
});

test('access refuses anything that is not a list of names', () => {
  for (const features of [undefined, 'leads', [1], ['leads; drop']]) {
    assert.throws(() => cleanAccess({ features, permissions: [] }), /features must be a list of names/);
  }
});

test('saving access keeps the other settings and writes what is blocked first', async () => {
  const changes = stubDatabase({ users: [ORGANIZATION], organizations: [{ settings: { auth_mode: 'dual' } }] });
  await OrganizationAdminService.updateAccess('org-1', {
    features: ['leads'],
    permissions: ['access_leads'],
    blockedPermissions: ['export_leads'],
  });
  assert.deepEqual(changes.map(({ table, method }) => [table, method]), [['organizations', 'PATCH'], ['users', 'PATCH']]);
  assert.deepEqual(changes[0]?.body.settings, { auth_mode: 'dual', blocked_permissions: ['export_leads'] });
  assert.deepEqual([changes[1]?.body.features, changes[1]?.body.permissions], [['leads'], ['access_leads']]);
});

test('an organization without a settings row gets one', async () => {
  const changes = stubDatabase({ users: [ORGANIZATION] });
  await OrganizationAdminService.updateAccess('org-1', { features: [], permissions: [], blockedPermissions: [] });
  assert.equal(changes[0]?.method, 'POST');
  assert.equal(changes[0]?.body.id, 'org-1');
});

test('only an organization can be changed here', async () => {
  const changes = stubDatabase({});
  await assert.rejects(OrganizationAdminService.updateDetails('user-9', { name: 'Someone' }), /Organization not found/);
  assert.equal(changes.length, 0);
});

test('a short password is refused and a good one is never stored as typed', async () => {
  const changes = stubDatabase({ users: [ORGANIZATION] });
  await assert.rejects(OrganizationAdminService.updateDetails('org-1', { password: 'short' }), /between 8 and 16/);
  assert.equal(changes.length, 0);
  await OrganizationAdminService.updateDetails('org-1', { password: 'long enough' });
  assert.equal(JSON.stringify(changes).includes('long enough'), false);
  assert.ok(changes[0]?.body.password_hash);
});

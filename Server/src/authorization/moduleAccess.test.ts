import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LegacyPermissionEvaluator } from './LegacyPermissionEvaluator.js';
import { MODULE_ACTION_TO_LEGACY } from './moduleActionMap.js';
import { resolveMemberEntitlements } from './roleEntitlementDefaults.js';
import type { AuthContext } from './types.js';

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
const can = (ctx: AuthContext, permission: string) => LegacyPermissionEvaluator.hasLegacyPermissionSyncAdmin(ctx, permission);

/** Every permission the routes of a module ask for. */
const permissionsOf = (module: string) => [
  ...new Set(Object.entries(MODULE_ACTION_TO_LEGACY).filter(([key]) => key.startsWith(`${module}.`)).flatMap(([, permission]) => permission)),
];

for (const module of ['hospital', 'factory']) {
  test(`an owner without the ${module} module cannot use any of it`, () => {
    const owner = context({ features: ['leads', 'support_tickets'] });
    assert.ok(permissionsOf(module).length > 2);
    assert.deepEqual(permissionsOf(module).filter((permission) => can(owner, permission)), []);
  });

  test(`an owner with the ${module} module can use all of it`, () => {
    const owner = context({ features: [module] });
    assert.deepEqual(permissionsOf(module).filter((permission) => !can(owner, permission)), []);
  });

  test(`${module} staff keep what they were given, however their login lists its modules`, () => {
    const given = permissionsOf(module);
    for (const userFeatures of [null, [], [module]]) {
      const entitled = resolveMemberEntitlements({
        role: 'other',
        orgPermissions: given,
        orgFeatures: [module, 'support_tickets'],
        userPermissions: given,
        userFeatures,
      });
      const staff = context({ legacyRole: 'other', userRole: 'other', organizationId: 'org-1', ...entitled });
      const refused = given.filter((permission) => entitled.permissions.includes(permission) && !can(staff, permission));
      assert.deepEqual(refused, [], JSON.stringify(userFeatures));
      assert.ok(entitled.permissions.length > 0);
    }
  });
}

test('an account from before modules were listed keeps the hospital', () => {
  assert.equal(can(context({ features: [] }), 'access_hospital_patients'), true);
});

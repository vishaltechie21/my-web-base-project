import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { Response } from 'express';
import type { CustomRequest } from '../../middleware/auth.js';

// Set before the import, so the test can never reach a real database.
process.env.SUPABASE_URL = 'http://database.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
const { authorize, authorizeAny } = await import('./authorize.js');
const { clearAuthorizationCaches } = await import('../authContextLoader.js');

const realFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => clearAuthorizationCaches());

/** An organization in the oldest auth mode, with these permissions switched off. */
function organizationWithout(...blocked: string[]) {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ settings: { auth_mode: 'legacy_only', blocked_permissions: blocked } }), {
      headers: { 'content-type': 'application/json' },
    });
}

/** The status the request ends with, or "passed". */
async function run(gate: ReturnType<typeof authorize>, userRole: string) {
  let result: number | 'passed' = 0;
  const response = {
    status(code: number) {
      result = code;
      return { json: () => undefined };
    },
  };
  await gate(
    { userId: 'user-1', userRole, organizationId: 'org-1' } as CustomRequest,
    response as unknown as Response,
    () => {
      result = 'passed';
    }
  );
  return result;
}

test('what the administrator switched off is refused, also in the oldest auth mode', async () => {
  organizationWithout('export_leads');
  assert.equal(await run(authorize('leads', 'export'), 'organization'), 403);
  assert.equal(await run(authorize('leads', 'export'), 'agent'), 403);
  assert.equal(await run(authorize('leads', 'create'), 'organization'), 'passed');
  assert.equal(await run(authorize('leads', 'export'), 'administrator'), 'passed');
});

test('nothing changes for an organization with nothing switched off', async () => {
  organizationWithout();
  assert.equal(await run(authorize('leads', 'export'), 'organization'), 'passed');
});

test('an action stays open while one of the permissions for it is left', async () => {
  organizationWithout('access_leads');
  assert.equal(await run(authorize('leads', 'view'), 'agent'), 'passed');
  const either = authorizeAny([
    { module: 'leads', action: 'create' },
    { module: 'leads', action: 'export' },
  ]);
  assert.equal(await run(either, 'agent'), 'passed');

  clearAuthorizationCaches();
  organizationWithout('access_leads', 'access_leads_readonly', 'assign_lead', 'export_leads');
  assert.equal(await run(authorize('leads', 'view'), 'agent'), 403);
  assert.equal(await run(either, 'agent'), 403);
});

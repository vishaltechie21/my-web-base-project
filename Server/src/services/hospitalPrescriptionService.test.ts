import assert from 'node:assert/strict';
import { after, test } from 'node:test';

// Set before the import: dotenv keeps values that already exist, so the test
// can never reach a real database.
process.env.SUPABASE_URL = 'http://database.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

const ORGANIZATION_ID = 'org-1';
const PRESCRIPTIONS = [
  // A partly dispensed prescription is stored as 'active'.
  { id: 'partly-dispensed', status: 'active' },
  { id: 'completed', status: 'completed' },
  { id: 'draft', status: 'draft' },
  { id: 'cancelled', status: 'cancelled' },
];

const realFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = realFetch;
});

test('follow-ups include dispensed prescriptions but not draft or cancelled ones', async () => {
  let query = new URLSearchParams();
  globalThis.fetch = async (input) => {
    query = new URL(input instanceof Request ? input.url : input).searchParams;
    const rows = PRESCRIPTIONS.filter((row) => query.get('status')?.includes(row.status));
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Content-Range': `0-1/${rows.length}` },
    });
  };

  const { HospitalPrescriptionService } = await import('./hospitalPrescriptionService.js');
  const result = await HospitalPrescriptionService.listFollowUps({ to: '2026-12-26' }, ORGANIZATION_ID);

  assert.deepEqual(result.data.map((row) => row.id), ['partly-dispensed', 'completed']);
  assert.equal(query.get('organization_id'), `eq.${ORGANIZATION_ID}`);
  assert.ok(query.getAll('follow_up_date').includes('lte.2026-12-26'));
});

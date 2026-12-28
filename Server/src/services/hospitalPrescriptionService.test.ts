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

test('used terms are counted per hospital, without durations or numbers', async () => {
  let query = new URLSearchParams();
  let calls = 0;
  globalThis.fetch = async (input) => {
    calls += 1;
    query = new URL(input instanceof Request ? input.url : input).searchParams;
    const rows = [
      { diagnosis: 'Viral fever', condition_name: null, symptoms: 'Fever, cough × 3 days' },
      { diagnosis: 'Dengue fever', condition_name: 'Hypertension, Asthma', symptoms: 'Cough x 2 weeks, Acid reflux 3 days' },
      { diagnosis: 'viral  fever ', condition_name: 'hypertension', symptoms: 'call 9876543210' },
    ];
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const { HospitalPrescriptionService } = await import('./hospitalPrescriptionService.js');
  const terms = await HospitalPrescriptionService.listUsedTerms(ORGANIZATION_ID);

  assert.deepEqual(terms.diagnosis, [
    { name: 'Viral fever', uses: 2 },
    { name: 'Dengue fever', uses: 1 },
  ]);
  assert.deepEqual(terms.condition[0], { name: 'Hypertension', uses: 2 });
  assert.deepEqual(terms.symptoms, [
    { name: 'cough', uses: 2 },
    { name: 'Fever', uses: 1 },
    { name: 'Acid reflux', uses: 1 },
  ]);
  assert.equal(query.get('organization_id'), `eq.${ORGANIZATION_ID}`);

  // Without a hospital nothing is read at all.
  calls = 0;
  assert.deepEqual((await HospitalPrescriptionService.listUsedTerms(null)).diagnosis, []);
  assert.equal(calls, 0);
});

test('prescription search finds the patient by name, inside the organization only', async () => {
  const requests: URL[] = [];
  let patients = [{ id: 'patient-1' }];
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push(url);
    const rows = url.pathname.endsWith('/hms_patients') ? patients : [PRESCRIPTIONS[0]];
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Content-Range': '0-0/1' },
    });
  };

  const { HospitalPrescriptionService } = await import('./hospitalPrescriptionService.js');
  await HospitalPrescriptionService.listPrescriptions({ search: 'Anita' }, ORGANIZATION_ID);

  const [patientSearch, prescriptionSearch] = requests;
  assert.match(patientSearch?.searchParams.get('or') ?? '', /full_name\.ilike\.%Anita%/);
  assert.equal(patientSearch?.searchParams.get('organization_id'), `eq.${ORGANIZATION_ID}`);
  assert.match(prescriptionSearch?.searchParams.get('or') ?? '', /prescription_no\.ilike\.%Anita%.*patient_id\.in\.\(patient-1\)/);
  assert.equal(prescriptionSearch?.searchParams.get('organization_id'), `eq.${ORGANIZATION_ID}`);

  // No matching patient must not turn into an empty or invalid id filter.
  requests.length = 0;
  patients = [];
  await HospitalPrescriptionService.listPrescriptions({ search: 'fever' }, ORGANIZATION_ID);
  assert.doesNotMatch(requests[1]?.searchParams.get('or') ?? '', /patient_id/);
});

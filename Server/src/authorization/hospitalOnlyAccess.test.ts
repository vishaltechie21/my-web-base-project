import assert from 'node:assert/strict';
import test from 'node:test';
import { isHospitalOnly, isOpenToHospitalOnly } from './hospitalOnlyAccess.js';

test('only organizations with nothing but hospital are limited', () => {
  assert.equal(isHospitalOnly(['hospital']), true);
  assert.equal(isHospitalOnly(['hospital', 'support_tickets']), true);
  assert.equal(isHospitalOnly(['hospital', 'leads']), false);
  assert.equal(isHospitalOnly(['hospital', 'personal_hrms']), false);
  assert.equal(isHospitalOnly(['leads']), false);
  assert.equal(isHospitalOnly([]), false);
});

test('hospital-only organizations keep the hospital and sign-in APIs', () => {
  for (const url of ['/api/hospital/patients?page=1', '/api/v2/auth/session', '/api/print-formats']) {
    assert.equal(isOpenToHospitalOnly(url), true, url);
  }
});

test('hospital-only organizations are refused every other API', () => {
  for (const url of ['/api/hr/employees', '/api/leads', '/api/accounts/hospital/invoices', '/api/hospitality', '/hrms/tasks']) {
    assert.equal(isOpenToHospitalOnly(url), false, url);
  }
});

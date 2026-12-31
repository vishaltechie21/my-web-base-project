import assert from 'node:assert/strict';
import test from 'node:test';
import { isOpenToEveryModule, isOpenToSingleModule, singleModuleOf } from './singleModuleAccess.js';

test('only organizations with nothing but one of these modules are limited', () => {
  for (const module of ['hospital', 'factory']) {
    assert.equal(singleModuleOf([module]), module);
    assert.equal(singleModuleOf([module, 'support_tickets']), module);
    assert.equal(singleModuleOf([module, 'leads']), null);
    assert.equal(singleModuleOf([module, 'personal_hrms']), null);
  }
  assert.equal(singleModuleOf(['hospital', 'factory']), null);
  assert.equal(singleModuleOf(['leads']), null);
  assert.equal(singleModuleOf(['constructor']), null);
  assert.equal(singleModuleOf(['support_tickets']), null);
  assert.equal(singleModuleOf([]), null);
});

test('each keeps its own API and the shared one', () => {
  for (const url of ['/api/v2/auth/session', '/api/print-formats', '/api/users/me?x=1']) {
    assert.equal(isOpenToEveryModule(url), true, url);
    assert.equal(isOpenToSingleModule('hospital', url), true, url);
    assert.equal(isOpenToSingleModule('factory', url), true, url);
  }
  assert.equal(isOpenToSingleModule('hospital', '/api/hospital/patients?page=1'), true);
  assert.equal(isOpenToSingleModule('factory', '/api/factory/setup'), true);
  // Bills of a factory are kept in Accounts.
  assert.equal(isOpenToSingleModule('factory', '/api/accounts/ledgers'), true);
});

test('each is refused every other API', () => {
  for (const url of ['/api/hr/employees', '/api/leads', '/hrms/tasks']) {
    assert.equal(isOpenToSingleModule('hospital', url), false, url);
    assert.equal(isOpenToSingleModule('factory', url), false, url);
  }
  for (const url of ['/api/accounts/hospital/invoices', '/api/hospitality', '/api/factory/setup']) {
    assert.equal(isOpenToSingleModule('hospital', url), false, url);
  }
  assert.equal(isOpenToSingleModule('factory', '/api/hospital/patients'), false);
});

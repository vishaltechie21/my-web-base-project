import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerFor } from './factoryMoney.js';

const later = (value: boolean) => new Promise<boolean>((resolve) => { setTimeout(() => resolve(value), 20); });
const order = { doc_no: 'PO-1', total_amount: 100, lines: [{ qty: 2, rate: 50 }], data: { pay_amount: 5, notes: null } };

test('money is left out at every depth for people who may not see it', async () => {
  assert.deepEqual(await answerFor(Promise.resolve(order), later(false)), { doc_no: 'PO-1', lines: [{ qty: 2 }], data: { notes: null } });
  assert.deepEqual(await answerFor(Promise.resolve(order), later(true)), order);
});

test('a refusal that comes before the permission is known is not left unhandled', async () => {
  const lost: unknown[] = [];
  const listen = (reason: unknown) => lost.push(reason);
  process.on('unhandledRejection', listen);
  await assert.rejects(answerFor(Promise.reject(new Error('Choose the store')), later(true)), /Choose the store/);
  process.off('unhandledRejection', listen);
  assert.deepEqual(lost, []);
});

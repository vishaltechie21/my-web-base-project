import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanStages, DEFAULT_STAGES, labelOf, stageWithoutUnits, type DealStage } from './dealStageRules.js';

const off = ['Site Visit', 'Quotation', 'Negotiation'];
/** What a loan agency sends. */
const loan = (extra: object[] = []) => [
  { key: 'Qualified', label: 'Interested', form: 'none' },
  { label: 'Documents Collected', color: 'info' },
  { label: 'Sent to Bank' },
  ...extra,
  ...off.map((key) => ({ key, label: key, active: false })),
  { key: 'Closed Won', label: 'Loan Disbursed', form: 'won_amount' },
  { key: 'Closed Lost', label: 'Rejected' },
];
const refused = (input: unknown, says: RegExp, saved: readonly DealStage[] = DEFAULT_STAGES) =>
  assert.throws(() => cleanStages(input, saved), (error: Error) => says.test(error.message));

test('the usual stages can be saved as they are', () => {
  assert.deepEqual(cleanStages(DEFAULT_STAGES, DEFAULT_STAGES), DEFAULT_STAGES);
});

test('a loan agency gets its own names, and the keys stay', () => {
  const stages = cleanStages(loan(), DEFAULT_STAGES);
  assert.deepEqual(stages.filter(({ active }) => active).map(({ key, label, form }) => [key, label, form]), [
    ['Qualified', 'Interested', 'none'],
    ['Documents Collected', 'Documents Collected', 'none'],
    ['Sent to Bank', 'Sent to Bank', 'none'],
    ['Closed Won', 'Loan Disbursed', 'won_amount'],
    ['Closed Lost', 'Rejected', 'lost'],
  ]);
  assert.equal(stageWithoutUnits(stages), 'Qualified');
  assert.equal(stageWithoutUnits(DEFAULT_STAGES), 'Site Visit');
});

test('a new name keeps the key, and a stage that was left out stays switched off', () => {
  const saved = cleanStages(loan(), DEFAULT_STAGES);
  const renamed = cleanStages(saved.filter(({ key }) => key !== 'Sent to Bank').map((stage) => (stage.key === 'Documents Collected' ? { ...stage, label: 'Papers' } : stage)), saved);
  assert.equal(labelOf('Documents Collected', renamed), 'Papers');
  assert.equal(renamed.find(({ key }) => key === 'Sent to Bank')?.active, false);
  refused([...renamed, { label: 'sent to bank' }], /already a stage/, renamed);
});

test('the first stage, won and lost cannot be moved or switched off', () => {
  const stages = cleanStages([...DEFAULT_STAGES].reverse().map((stage) => ({ ...stage, active: false, form: stage.key === 'Closed Won' ? 'won_amount' : stage.form })), DEFAULT_STAGES);
  assert.deepEqual(stages.filter(({ active }) => active).map(({ key }) => key), ['Qualified', 'Closed Won', 'Closed Lost']);
  assert.equal(stages.at(-1)?.key, 'Closed Lost');
});

test('what cannot be right is refused', () => {
  refused('x', /list of stages/);
  refused(loan([{ label: 'A' }]), /2 to 40/);
  refused(loan([{ label: 'Sent, or not' }]), /2 to 40/);
  refused(loan([{ label: 'Other' }]), /already a stage/);
  refused(loan([{ label: 'interested' }]), /Two stages/);
  refused(loan([{ key: 'King', label: 'King' }]), /not found/);
  refused(loan([{ key: 'Qualified', label: 'Again' }]), /twice/);
  refused(loan(Array.from({ length: 8 }, (_, index) => ({ label: `Step ${index}` }))), /At most 12/);
  refused(DEFAULT_STAGES.map((stage) => (stage.key === 'Closed Won' ? { ...stage, form: 'won_amount' } : stage)), /works with units/);
});

test('a stage may be written in Hindi, and an unknown one is shown by its key', () => {
  assert.ok(cleanStages(loan([{ label: 'काग़ज़ मिले' }]), DEFAULT_STAGES).some(({ key }) => key === 'काग़ज़ मिले'));
  assert.equal(labelOf('Gone', DEFAULT_STAGES), 'Gone');
  assert.equal(labelOf(null, DEFAULT_STAGES), 'Qualified');
});

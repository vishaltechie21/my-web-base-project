import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FACTORY_TEMPLATES, gstOf, type FactorySettings } from '../config/factoryTemplates.js';
import { MASTER_KINDS, documentKind, isDocumentKind, masterKind } from '../config/factoryKinds.js';
import { fieldValues, fieldsOf, importRows, masterRow, settingsFrom, partyRow } from './factoryInput.js';

const settings: FactorySettings = { factory_type: 'shoes', ...FACTORY_TEMPLATES['shoes']!.settings };
const fields = fieldsOf('material', masterKind('material').fields, settings);

test('every template can be saved as it is', () => {
  for (const [type, template] of Object.entries(FACTORY_TEMPLATES)) {
    const own = { factory_type: type, ...template.settings };
    assert.deepEqual(settingsFrom({ ...own }, own), own);
  }
});

test('a material keeps known fields and drops the rest', () => {
  const row = masterRow(MASTER_KINDS.material, fields, { name: ' Nappa ', unit: 'sq ft', data: { colour: 'Black', category: '', hacked: 'x' } }, true);
  assert.equal(row['name'], 'Nappa');
  assert.deepEqual(row['data'], { category: null, hsn: null, gst_rate: null, thickness: null, colour: 'Black' });
});

test('a new material needs a unit, an old one keeps its own', () => {
  assert.throws(() => masterRow(MASTER_KINDS.material, fields, { name: 'Glue' }, true), /Choose the unit/);
  assert.equal('unit' in masterRow(MASTER_KINDS.material, fields, { name: 'Glue' }, false), false);
});

test('an import names every bad row and loads nothing', () => {
  const rows = [{ row: 2, name: 'Sole', unit: 'pair' }, { row: 3, name: '' }, { row: 4, name: 'Lace', opening_qty: 'many' }, { row: 5, name: 'sole' }];
  assert.throws(() => importRows(fields, rows), (error: Error) =>
    /Row 3: the name is missing; Row 4: Opening quantity.*; Row 5: "sole" is also on row 2\. Nothing was loaded\./.test(error.message));
});

test('a blank cell does not clear what is saved', () => {
  const [row] = importRows(fields, [{ name: 'Sole', data: { colour: '', thickness: '2' } }]);
  assert.deepEqual(row!['data'], { thickness: '2' });
  assert.equal('unit' in row! || 'reorder_level' in row!, false);
});

test('a factory adds its own field', () => {
  const next = settingsFrom({ fields: { material: [{ label: 'Tannery Name', type: 'select', options: ['A', 'A', ' B '] }], nonsense: [{}] } }, settings);
  assert.deepEqual(next.fields, { material: [{ key: 'tannery_name', label: 'Tannery Name', type: 'select', options: ['A', 'B'] }] });
  assert.deepEqual(next.units, settings.units);
});

test('own fields may not hide a built-in one', () => {
  assert.throws(() => settingsFrom({ fields: { material: [{ label: 'Category' }] } }, settings), /already a field/);
  assert.throws(() => settingsFrom({ fields: { stock_count: [{ label: 'Place id' }] } }, settings), /already a field/);
  assert.throws(() => settingsFrom({ units: [] }, settings), /at least one unit/);
});

test('a supplier GSTIN is checked', () => {
  assert.equal(partyRow({ name: 'Agra Leather', gstin: '09abcde1234f1zy' }).gstin, '09ABCDE1234F1ZY');
  assert.throws(() => partyRow({ name: 'Agra Leather', gstin: '123' }), /GSTIN/);
  // One wrong sign.
  assert.throws(() => partyRow({ name: 'Agra Leather', gstin: '09ABCDE1243F1ZY' }), /GSTIN/);
});

test('inherited names are not kinds', () => {
  assert.equal(isDocumentKind('constructor'), false);
  assert.equal(isDocumentKind('purchase_order'), true);
});

test('each type of factory starts with its own stages', () => {
  const stages = Object.fromEntries(Object.entries(FACTORY_TEMPLATES).map(([type, template]) => [type, template.stages.join(' > ')]));
  assert.equal(stages['shoes'], 'Cutting > Stitching > Lasting > Finishing > Packing');
  assert.equal(stages['garments'], 'Cutting > Sewing > Washing > Packing');
  assert.equal(stages['furniture'], 'Cutting > Assembly > Polishing > Packing');
  assert.equal(stages['electronics'], 'PCB Assembly > Testing > Packaging');
});

test('an e-way bill number has 12 numbers', () => {
  const later = documentKind('dispatch').fields.filter(({ canComeLater }) => canComeLater);
  assert.deepEqual(later.map(({ key }) => key), ['transporter', 'vehicle_no', 'lr_no', 'eway_no', 'eway_till']);
  assert.equal(fieldValues(later, { eway_no: '1234 5678 9012' })['eway_no'], '123456789012');
  assert.throws(() => fieldValues(later, { eway_no: '12345' }), /12 numbers/);
});

test('GST settings saved before the e-way bill limit existed get the usual one', () => {
  const gst = { scheme: 'regular' as const, gstin: '09ABCDE1234F1ZY', state_code: '09', rules: [] };
  assert.equal(gstOf({ ...settings, gst }).eway_limit, 50000);
  assert.equal(gstOf({ ...settings, gst: { ...gst, eway_limit: 100000 } }).eway_limit, 100000);
});

/** Turns what a form or an Excel file sends into clean values, or says what is wrong. */

import { ServiceError, hasOwn } from '../utils/serviceHelpers.js';
import {
  DOCUMENT_KINDS,
  MASTER_KINDS,
  SETTING_LISTS,
  type FactoryField,
  type MasterKind,
} from '../config/factoryKinds.js';
import { EWAY_LIMIT, type FactorySettings, type GstRule, type GstSettings } from '../config/factoryTemplates.js';
import { GST_STATES } from '../config/gstStates.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
/** The largest number the quantity columns hold. */
const MAX_NUMBER = 99_999_999_999;
const DAY_MS = 86_400_000;

export type Row = Record<string, unknown>;

export const fail = (message: string): never => {
  throw new ServiceError(message, 400);
};

export const asRow = (value: unknown): Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Row) : {};

export function text(value: unknown, max = 200): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '';
}

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

export function uuid(value: unknown, message: string): string {
  return isUuid(value) ? value : fail(message);
}

/** A number of at most `decimals` places. Blank is 0. */
export function amount(value: unknown, label: string, decimals = 3): number {
  const blank = value === undefined || value === null || value === '';
  const number = blank ? 0 : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > MAX_NUMBER) return fail(`${label} must be a number, 0 or more`);
  return Number(number.toFixed(decimals));
}

export function date(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  const isReal = typeof value === 'string' && DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
  return isReal ? value : fail(`${label} is not a valid date`);
}

/** The date of a paper: today when blank, never in the future. */
export function pastDate(value: unknown, now = Date.now()): string {
  const day = date(value, 'The date') ?? new Date(now).toISOString().slice(0, 10);
  // India is ahead of the server's clock, so its "today" may be tomorrow here.
  if (Date.parse(day) > now + DAY_MS) fail('The date is in the future');
  return day;
}

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** The last sign of a GSTIN is worked out from the others, so a typing mistake shows. */
function gstinCheck(gstin: string): string {
  const sum = [...gstin.slice(0, 14)].reduce((total, sign, index) => {
    const value = DIGITS.indexOf(sign) * (1 + (index % 2));
    return total + Math.floor(value / 36) + (value % 36);
  }, 0);
  return DIGITS[(36 - (sum % 36)) % 36]!;
}

/** Blank, or a GSTIN that can be right. */
function gstinFrom(value: unknown): string {
  const gstin = text(value, 20).toUpperCase().replace(/\s/g, '');
  return !gstin || (GSTIN.test(gstin) && hasOwn(GST_STATES, gstin.slice(0, 2)) && gstin.endsWith(gstinCheck(gstin))) ? gstin : fail('The GSTIN is not valid. Check its 15 letters and numbers.');
}

/**
 * Keeps the fields this factory uses and checks each one. A blank becomes
 * `null`, which removes the old value when it is saved.
 */
export function fieldValues(fields: FactoryField[], input: unknown): Record<string, string | number | null> {
  const source = asRow(input);
  const values: Record<string, string | number | null> = {};
  for (const field of fields) {
    const value = text(source[field.key], 500);
    if (!value) {
      if (field.required) fail(`Enter: ${field.label}`);
      values[field.key] = null;
    } else if (field.type === 'number') {
      values[field.key] = amount(value, field.label);
    } else if (field.type === 'date') {
      values[field.key] = date(value, field.label);
    } else if (field.type === 'employee') {
      values[field.key] = uuid(value, `${field.label}: choose from the list`);
    } else if (field.format === 'eway_no') {
      const number = value.replace(/[\s-]/g, '');
      values[field.key] = /^\d{12}$/.test(number) ? number : fail('An e-way bill number has 12 numbers');
    } else if (field.format === 'gstin') {
      values[field.key] = gstinFrom(value);
    } else {
      values[field.key] = value;
    }
  }
  return values;
}

/** The built-in fields of a list or paper plus the factory's own. */
export function fieldsOf(kind: string, builtIn: FactoryField[], settings: FactorySettings | null): FactoryField[] {
  return [...builtIn, ...(settings?.fields[kind] ?? [])];
}

export function masterRow(kind: MasterKind, fields: FactoryField[], input: Row, isNew: boolean): Row {
  const name = text(input['name'], 160);
  if (!name) fail('Enter the name');
  // The login of a worker is a column of its own, so the database can check it.
  const { user_id, ...data } = fieldValues(fields, input['data']);
  const row: Row = { name, code: text(input['code'], 40), data, ...(user_id === undefined ? {} : { user_id }) };
  if (kind.hasStock) {
    const unit = text(input['unit'], 20);
    if (!unit && isNew) fail('Choose the unit');
    if (unit) row['unit'] = unit;
    row['reorder_level'] = amount(input['reorder_level'], 'Reorder level');
  }
  if (typeof input['is_active'] === 'boolean') row['is_active'] = input['is_active'];
  return row;
}

const MAX_IMPORT_ROWS = 2000;

/** Checks a whole sheet and reports up to five bad rows at once. */
export function importRows(fields: FactoryField[], input: unknown): Row[] {
  if (!Array.isArray(input) || input.length === 0) return fail('The file has no rows');
  if (input.length > MAX_IMPORT_ROWS) return fail(`Load at most ${MAX_IMPORT_ROWS} rows at a time`);
  const problems: string[] = [];
  const names = new Map<string, number>();
  const rows = input.map((raw, index) => {
    const source = asRow(raw);
    // Row 1 of the sheet is the headings.
    const line = Number(source['row']) || index + 2;
    try {
      const name = text(source['name'], 160) || fail('the name is missing');
      const code = text(source['code'], 40);
      const key = (code || name).toLowerCase();
      if (names.has(key)) fail(`"${code || name}" is also on row ${names.get(key)}`);
      names.set(key, line);
      const row: Row = { name, code };
      const unit = text(source['unit'], 20);
      if (unit) row['unit'] = unit;
      if (text(source['reorder_level'])) row['reorder_level'] = amount(source['reorder_level'], 'Reorder level');
      row['opening_qty'] = amount(source['opening_qty'], 'Opening quantity');
      row['opening_rate'] = amount(source['opening_rate'], 'Rate', 4);
      // Only what the sheet holds, so a blank cell never clears a saved value.
      const values = fieldValues(fields.map((field) => ({ ...field, required: false })), source['data']);
      row['data'] = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null));
      return row;
    } catch (error) {
      problems.push(`Row ${line}: ${(error as Error).message}`);
      return {};
    }
  });
  if (problems.length > 0) {
    const more = problems.length > 5 ? `; and ${problems.length - 5} more` : '';
    fail(`${problems.slice(0, 5).join('; ')}${more}. Nothing was loaded.`);
  }
  return rows;
}

/** What a bill needs to know about a supplier or a customer. The state comes from the GSTIN, if there is one. */
export function partyDetails(input: Row) {
  const gstin = gstinFrom(input['gstin']);
  const state = text(input['state_code'], 2);
  if (!gstin && state && !hasOwn(GST_STATES, state)) fail('Choose the state from the list');
  return { gstin, state_code: gstin ? gstin.slice(0, 2) : state, address: text(input['address'], 300), phone: text(input['phone'], 20) };
}

/** A new supplier or customer. */
export const partyRow = (input: Row) => ({ name: text(input['name'], 160) || fail('Enter the name'), ...partyDetails(input) });

/** Names already used inside `data`, which a factory's own field may not take. */
const RESERVED_KEYS = new Set([
  'place_id', 'finishes', 'cancel_reason', 'opening',
  'colours', 'bom', 'route', 'recipe', 'article_id', 'articles', 'order_no',
  'stage_id', 'stage', 'worker_id', 'worker', 'materials', 'rejected', 'pay_amount',
  'job_worker_id', 'job_worker', 'sent_no', 'makes', 'is_last', 'to_place_id', 'order_finishes',
  'after', 'from', 'workers', 'paid_now', 'account', 'gst_rate',
]);
const FIELD_TYPES: ReadonlyArray<FactoryField['type']> = ['text', 'number', 'date', 'select'];
const MAX_CHOICES = 100;
const MAX_OWN_FIELDS = 20;

function choices(value: unknown): string[] {
  const list = Array.isArray(value) ? value.map((entry) => text(entry, 60)).filter(Boolean) : [];
  return [...new Set(list)].slice(0, MAX_CHOICES);
}

const keyFrom = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);

const MAX_GST_RULES = 20;

function gstRule(raw: unknown): GstRule {
  const source = asRow(raw);
  const from = date(source['from'], 'The first day of a GST rate') ?? fail('Every GST rate needs its first day');
  const rate = (key: string) => {
    if (text(source[key]) === '') fail('Enter the GST rate');
    const value = amount(source[key], 'The GST rate', 2);
    return value <= 100 ? value : fail('A GST rate is at most 100%');
  };
  const upto = amount(source['upto'], 'The price limit', 2);
  return { from, rate: rate('rate'), ...(upto > 0 ? { upto, rate_above: rate('rate_above') } : {}) };
}

export function gstSettings(input: unknown): GstSettings {
  const source = asRow(input);
  const scheme = (['regular', 'composition', 'none'] as const).find((entry) => entry === source['scheme']) ?? fail('Say if the factory charges GST');
  const gstin = scheme === 'none' ? '' : gstinFrom(source['gstin']) || fail('Enter the GSTIN of the factory');
  const list = Array.isArray(source['rules']) ? source['rules'] : [];
  if (list.length > MAX_GST_RULES) fail(`Use at most ${MAX_GST_RULES} GST rates`);
  const rules = list.map(gstRule).sort((a, b) => b.from.localeCompare(a.from));
  if (new Set(rules.map(({ from }) => from)).size < rules.length) fail('Two GST rates start on the same day');
  const limit = text(source['eway_limit']) === '' ? EWAY_LIMIT : amount(source['eway_limit'], 'The e-way bill limit', 0);
  return { scheme, gstin, state_code: gstin.slice(0, 2), rules, eway_limit: limit };
}

/** The settings a factory may save. Anything it leaves out keeps its value. */
export function settingsFrom(input: Row, current: FactorySettings): FactorySettings {
  const next: FactorySettings = { ...current };
  for (const list of SETTING_LISTS) {
    if (input[list] !== undefined) next[list] = choices(input[list]);
  }
  if (next.units.length === 0) fail('Keep at least one unit');
  if (input['receive_tolerance'] !== undefined) {
    next.receive_tolerance = amount(input['receive_tolerance'], 'Extra allowed', 1);
    if (next.receive_tolerance > 100) fail('Extra allowed is at most 100%');
  }
  if (input['gst'] !== undefined) next.gst = gstSettings(input['gst']);
  if (input['fields'] === undefined) return next;

  const builtIn: Record<string, { fields: FactoryField[] }> = { ...MASTER_KINDS, ...DOCUMENT_KINDS };
  next.fields = {};
  for (const [kind, list] of Object.entries(asRow(input['fields']))) {
    if (!hasOwn(builtIn, kind) || !Array.isArray(list)) continue;
    if (list.length > MAX_OWN_FIELDS) fail(`Use at most ${MAX_OWN_FIELDS} extra fields`);
    const taken = new Set([...RESERVED_KEYS, ...builtIn[kind]!.fields.map(({ key }) => key)]);
    next.fields[kind] = list.map((raw): FactoryField => {
      const source = asRow(raw);
      const label = text(source['label'], 60) || fail('Every extra field needs a name');
      const key = keyFrom(text(source['key'], 30)) || keyFrom(label) || fail(`"${label}" needs at least one English letter or number`);
      if (taken.has(key)) fail(`There is already a field called "${label}"`);
      taken.add(key);
      const type = FIELD_TYPES.find((entry) => entry === source['type']) ?? 'text';
      const options = choices(source['options']);
      if (type === 'select' && options.length === 0) fail(`Add the choices for "${label}"`);
      return { key, label, type, ...(type === 'select' ? { options } : {}), ...(source['required'] === true ? { required: true } : {}) };
    });
  }
  return next;
}

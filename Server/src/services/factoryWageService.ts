/**
 * Wages. The work is already entered, with what it pays. Here it is added up for a
 * period, together with daily wages, extras and advances, and closed. The database
 * pays everybody in the same step, so nobody can be paid twice or left out.
 */

import { DOCUMENT_KINDS } from '../config/factoryKinds.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { call, organizationOf, readSetup } from './factoryDatabase.js';
import { amount, asRow, date, fail, fieldsOf, fieldValues, isUuid, pastDate, text, uuid, type Row } from './factoryInput.js';
import { FactoryRecordService } from './factoryRecordService.js';

const MAX_WORKERS = 1000;

/** What a person typed for one worker. The earnings themselves are worked out again in the database. */
function wageLine(raw: unknown): Row {
  const row = asRow(raw);
  const name = text(row['name'], 60) || 'A worker';
  const note = text(row['note'], 200);
  return {
    worker_id: uuid(row['worker_id'], 'Choose the workers from the list'),
    // The database refuses the sheet if this is no longer what they earned.
    seen_pay: amount(row['seen_pay'], `${name}: piece work`, 2),
    days: amount(row['days'], `${name}: days`, 2),
    extra: amount(row['extra'], `${name}: extra`, 2),
    deduction: amount(row['deduction'], `${name}: advance`, 2),
    ...(note ? { note } : {}),
  };
}

export class FactoryWageService {
  /** The period that is not closed yet, up to a chosen day, with the work of each worker. */
  static open(scope: OrganizationScope, to: unknown) {
    return call<Row>('fn_fac_wages', { p_org: organizationOf(scope), p_to: date(to, 'The last day') });
  }

  static async close(scope: OrganizationScope, input: Row) {
    const org = organizationOf(scope);
    const lines = Array.isArray(input['lines']) ? input['lines'] : [];
    if (lines.length === 0) fail('There are no wages to close');
    if (lines.length > MAX_WORKERS) fail(`Use at most ${MAX_WORKERS} workers`);
    const { settings } = await readSetup(org);
    const { prefix, fields } = DOCUMENT_KINDS.wage_sheet;
    const saved = await call<{ id: string }>('fn_fac_close_wages', {
      p_org: org,
      p_actor: scope.actorId,
      p_doc: {
        prefix,
        request_key: uuid(input['request_key'], 'This form is out of date. Open it again.'),
        doc_date: pastDate(input['doc_date']),
        // Without an account the wages are owed, and paid later in Accounts.
        account_id: isUuid(input['account_id']) ? input['account_id'] : null,
        data: fieldValues(fieldsOf('wage_sheet', fields, settings?.data ?? null), input['data']),
      },
      p_lines: lines.map(wageLine),
    });
    return FactoryRecordService.getDocument(scope, 'wage_sheet', saved.id);
  }
}

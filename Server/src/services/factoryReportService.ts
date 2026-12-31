/** Reports for the owner and the CA: what was billed, the files for Tally, and what goods cost. */

import type { FactoryPermission } from '../config/factoryKinds.js';
import type { OrganizationScope } from '../utils/requestScope.js';
import { ServiceError, hasOwn, round2 } from '../utils/serviceHelpers.js';
import { call, organizationOf } from './factoryDatabase.js';
import { date, fail, type Row } from './factoryInput.js';
import { tallyFiles, type TradeVoucher } from './factoryTallyExport.js';

const MAX_DAYS = 366;
const TAXES = ['taxable', 'cgst', 'sgst', 'igst'] as const;

type Period = { p_org: string; p_from: string; p_to: string };
const tradeVouchers = (period: Period) => call<TradeVoucher[]>('fn_fac_trade_vouchers', period);

/** What was sold by HSN code and rate, less what came back. The GST return asks for it. */
function hsnSummary(vouchers: TradeVoucher[]) {
  const rows = new Map<string, { hsn: string; unit: string; gst_rate: number; qty: number } & Record<(typeof TAXES)[number], number>>();
  for (const { type, is_cancelled, bill } of vouchers) {
    if (is_cancelled || !bill || type === 'purchase_invoice') continue;
    const sign = type === 'credit_note' ? -1 : 1;
    for (const line of bill.lines) {
      const { hsn = '', unit = '', gst_rate } = line;
      const key = `${hsn}|${unit}|${gst_rate}`;
      const row = rows.get(key) ?? { hsn, unit, gst_rate, qty: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      row.qty = Number((row.qty + sign * line.qty).toFixed(3));
      for (const tax of TAXES) row[tax] = round2(row[tax] + sign * line[tax]);
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.hsn.localeCompare(b.hsn) || a.gst_rate - b.gst_rate);
}

async function bills(period: Period) {
  const vouchers = await tradeVouchers(period);
  return {
    bills: vouchers.map(({ bill, entries: _entries, narration: _narration, bill_ref: _ref, bill_ref_type: _type, ...row }) => ({
      ...row,
      gstin: bill?.party.gstin ?? null,
      place: bill?.place.state ?? null,
      against: bill?.against?.no ?? null,
      ...Object.fromEntries(TAXES.map((tax) => [tax, bill?.[tax] ?? 0])),
      round_off: bill?.round_off ?? 0,
      total: bill?.total ?? row.total,
    })),
    hsn: hsnSummary(vouchers),
  };
}

const REPORTS = {
  bills: { permission: 'dispatch', read: bills },
  tally: { permission: 'dispatch', read: async (period: Period) => tallyFiles(await tradeVouchers(period)) },
  costs: { permission: 'manage', read: (period: Period) => call<Row>('fn_fac_costs', period) },
} satisfies Record<string, { permission: FactoryPermission; read: (period: Period) => Promise<unknown> }>;

export type ReportName = keyof typeof REPORTS;
export const isReport = (name: unknown): name is ReportName => typeof name === 'string' && hasOwn(REPORTS, name);
export const reportPermission = (name: ReportName): FactoryPermission => REPORTS[name].permission;

export function readReport(scope: OrganizationScope, name: string, query: Row): Promise<unknown> {
  if (!isReport(name)) throw new ServiceError('Not found', 404);
  const from = date(query['from'], 'The first day') ?? fail('Choose the first day');
  const to = date(query['to'], 'The last day') ?? fail('Choose the last day');
  if (to < from) fail('The last day is before the first day');
  if (Date.parse(to) - Date.parse(from) > MAX_DAYS * 86_400_000) fail('Choose at most one year');
  return REPORTS[name].read({ p_org: organizationOf(scope), p_from: from, p_to: to });
}

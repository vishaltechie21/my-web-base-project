/**
 * Bills as Tally XML: first the ledgers (import as Masters), then the vouchers.
 *
 * In Tally a debit is ISDEEMEDPOSITIVE "Yes" with a negative amount, and a credit is
 * "No" with a positive one. Ledgers that are already there are left as they are.
 */

import { GST_STATES } from '../config/gstStates.js';
import type { Bill } from './factoryBillPlanner.js';

export interface TradeEntry {
  ledger_id: string;
  ledger: string;
  code: string | null;
  type: string;
  gstin: string | null;
  state_code: string | null;
  is_party: boolean;
  dr_cr: 'DR' | 'CR';
  amount: number;
}

/** A row of `fn_fac_trade_vouchers`. */
export interface TradeVoucher {
  id: string;
  type: 'sales_invoice' | 'credit_note' | 'purchase_invoice';
  no: string;
  date: string;
  reference_no: string | null;
  is_cancelled: boolean;
  narration: string | null;
  total: number;
  party: string;
  bill: Bill | null;
  document_id: string | null;
  kind: string | null;
  doc_no: string | null;
  bill_ref: string | null;
  bill_ref_type: string | null;
  entries: TradeEntry[] | null;
}

const VOUCHER_TYPES = { sales_invoice: 'Sales', credit_note: 'Credit Note', purchase_invoice: 'Purchase' } as const;
const GROUPS: Record<string, string> = {
  'INC-FAC-SALES': 'Sales Accounts',
  'INC-FAC-RETURNS': 'Sales Accounts',
  'EXP-FAC-PURCHASES': 'Purchase Accounts',
  'EXP-FAC-JOBWORK': 'Direct Expenses',
  'EXP-ROUND-OFF': 'Indirect Expenses',
};
const TAX_HEADS: Record<string, string> = { CGST: 'Central Tax', SGST: 'State Tax', IGST: 'Integrated Tax' };

const escape = (value: unknown) =>
  String(value ?? '')
    // XML has no way to write these, and Tally stops at the first one.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
const tag = (name: string, value: unknown) => (value === null || value === undefined || value === '' ? '' : `<${name}>${escape(value)}</${name}>`);
const day = (date: string) => date.replace(/-/g, '');

const envelope = (report: string, messages: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA>` +
  `<REQUESTDESC><REPORTNAME>${report}</REPORTNAME></REQUESTDESC><REQUESTDATA>\n` +
  messages.map((message) => `<TALLYMESSAGE xmlns:UDF="TallyUDF">${message}</TALLYMESSAGE>\n`).join('') +
  `</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>\n`;

/** Ledger names have to be different in Tally, as they are in Accounts. */
function ledgerMaster(entry: TradeEntry, voucher: TradeVoucher): string {
  const head = Object.keys(TAX_HEADS).find((key) => entry.code?.endsWith(`-${key}`));
  const group = entry.is_party ? (voucher.type === 'purchase_invoice' ? 'Sundry Creditors' : 'Sundry Debtors') : head ? 'Duties & Taxes' : (GROUPS[entry.code ?? ''] ?? 'Indirect Expenses');
  const party = voucher.bill?.party;
  const state = entry.is_party ? (GST_STATES[entry.gstin?.slice(0, 2) || entry.state_code || ''] ?? '') : '';
  return (
    `<LEDGER NAME="${escape(entry.ledger)}" ACTION="Create"><NAME.LIST TYPE="String">${tag('NAME', entry.ledger)}</NAME.LIST>${tag('PARENT', group)}` +
    `<ISBILLWISEON>${entry.is_party ? 'Yes' : 'No'}</ISBILLWISEON>` +
    (head ? `<TAXTYPE>GST</TAXTYPE>${tag('GSTDUTYHEAD', TAX_HEADS[head])}` : '') +
    (entry.is_party
      ? (party?.address ? `<ADDRESS.LIST TYPE="String">${tag('ADDRESS', party.address)}</ADDRESS.LIST>` : '') +
        `<COUNTRYOFRESIDENCE>India</COUNTRYOFRESIDENCE>${tag('LEDSTATENAME', state)}${tag('GSTREGISTRATIONTYPE', entry.gstin ? 'Regular' : 'Unregistered')}${tag('PARTYGSTIN', entry.gstin)}`
      : '') +
    `</LEDGER>`
  );
}

function voucherXml(voucher: TradeVoucher): string {
  const type = VOUCHER_TYPES[voucher.type];
  const entries = (voucher.entries ?? []).map((entry) => {
    const isDebit = entry.dr_cr === 'DR';
    const amount = `${isDebit ? '-' : ''}${entry.amount.toFixed(2)}`;
    const allocation =
      entry.is_party && voucher.bill_ref
        ? `<BILLALLOCATIONS.LIST>${tag('NAME', voucher.bill_ref)}<BILLTYPE>${voucher.bill_ref_type === 'agst_ref' ? 'Agst Ref' : 'New Ref'}</BILLTYPE><AMOUNT>${amount}</AMOUNT></BILLALLOCATIONS.LIST>`
        : '';
    return `<ALLLEDGERENTRIES.LIST>${tag('LEDGERNAME', entry.ledger)}<ISDEEMEDPOSITIVE>${isDebit ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE><ISPARTYLEDGER>${entry.is_party ? 'Yes' : 'No'}</ISPARTYLEDGER><AMOUNT>${amount}</AMOUNT>${allocation}</ALLLEDGERENTRIES.LIST>`;
  });
  const { bill } = voucher;
  return (
    `<VOUCHER REMOTEID="${escape(voucher.id)}" VCHTYPE="${type}" ACTION="Create" OBJVIEW="Accounting Voucher View">` +
    `<DATE>${day(voucher.date)}</DATE><EFFECTIVEDATE>${day(voucher.date)}</EFFECTIVEDATE><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME>${tag('VOUCHERNUMBER', voucher.no)}` +
    `${tag('REFERENCE', voucher.type === 'credit_note' ? bill?.against?.no : (voucher.reference_no ?? voucher.doc_no))}<PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>` +
    `${tag('PARTYLEDGERNAME', voucher.party)}${tag('PARTYGSTIN', bill?.party.gstin)}${tag('STATENAME', bill?.party.state)}<COUNTRYOFRESIDENCE>India</COUNTRYOFRESIDENCE>${tag('PLACEOFSUPPLY', bill?.place.state)}` +
    `${tag('NARRATION', voucher.narration)}${entries.join('')}</VOUCHER>`
  );
}

/** Cancelled bills are left out; they are in the bill list. */
export function tallyFiles(vouchers: TradeVoucher[]): { ledgers: string; vouchers: string; count: number } {
  const live = vouchers.filter(({ is_cancelled, entries }) => !is_cancelled && entries?.length);
  const ledgers = new Map<string, string>();
  for (const voucher of live) {
    for (const entry of voucher.entries!) if (!ledgers.has(entry.ledger_id)) ledgers.set(entry.ledger_id, ledgerMaster(entry, voucher));
  }
  return { ledgers: envelope('All Masters', [...ledgers.values()]), vouchers: envelope('Vouchers', live.map(voucherXml)), count: live.length };
}

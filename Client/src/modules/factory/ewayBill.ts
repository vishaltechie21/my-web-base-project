/** What the e-way bill portal asks, taken from a bill, and when to remind about it. */

import { formatCount, formatDate, formatMoney } from '@shared/utils/formatters';
import type { GstSettings } from './billTypes';
import type { FactoryDocument } from './factoryTypes';

/** Why an e-way bill may be needed, or nothing. The factory decides: some goods and distances are free of it. */
export function ewayReminder({ kind, status, bill, data, job_worker }: FactoryDocument, gst: GstSettings): string | null {
  if (status === 'cancelled' || data.eway_no) return null;
  if (kind === 'dispatch' && bill && bill.scheme !== 'none' && bill.total > gst.eway_limit) {
    return `The bill is above ${formatMoney(gst.eway_limit).replace('.00', '')}. An e-way bill is usually needed before the goods leave.`;
  }
  const theirs = job_worker?.gstin?.slice(0, 2);
  if (kind === 'jobwork_out' && status === 'open' && gst.state_code && theirs && theirs !== gst.state_code) {
    return 'The job worker is in another state. Goods sent there need an e-way bill, whatever they are worth.';
  }
  return null;
}

/** An Indian PIN code has six numbers and never starts with 0. The last one in the address counts. */
export const pinCodeOf = (address: string | null | undefined): string | null =>
  [...(address ?? '').matchAll(/(?<!\d)[1-9]\d{2}\s?\d{3}(?!\d)/g)].at(-1)?.[0].replace(/\s/g, '') ?? null;

export interface EwayRow {
  label: string;
  /** Empty when it is not known yet. */
  value: string;
}

/** Everything of a bill the portal asks, in its order. Empty without a bill. */
export function ewayRows({ bill, data }: FactoryDocument, factory: { name: string; address: string }): EwayRow[] {
  if (!bill) return [];
  const { seller, party, place } = bill;
  const money = (value: number) => value.toFixed(2);
  const tax = ({ gst_rate }: { gst_rate: number }) => (bill.is_interstate ? `IGST ${gst_rate}%` : `CGST ${gst_rate / 2}% + SGST ${gst_rate / 2}%`);
  return [
    ['Transaction', 'Outward, Supply'],
    ['Document type', bill.title],
    ['Document no.', bill.no],
    ['Document date', formatDate(bill.date, 'dd/MM/yyyy')],
    ['From GSTIN', seller.gstin],
    ['From name', factory.name],
    ['From address', factory.address.replace(/\s*\n\s*/g, ', ')],
    ['From PIN code', pinCodeOf(factory.address)],
    ['From state', seller.state],
    // What the portal takes for a buyer without a GSTIN.
    ['To GSTIN', party.gstin || 'URP'],
    ['To name', party.name],
    ['To address', data.ship_to || party.address],
    ['To PIN code', pinCodeOf(String(data.ship_to ?? '')) ?? pinCodeOf(party.address)],
    ['To state', party.state || place.state],
    ...bill.lines.flatMap((line, index) => [
      [`Item ${index + 1}`, line.name],
      [`Item ${index + 1} HSN`, line.hsn],
      [`Item ${index + 1} quantity`, `${formatCount(line.qty)} ${line.unit ?? ''}`.trim()],
      [`Item ${index + 1} value`, money(line.taxable)],
      [`Item ${index + 1} GST`, tax(line)],
    ]),
    ['Value before GST', money(bill.taxable)],
    ...(bill.is_interstate ? [['IGST', money(bill.igst)]] : [['CGST', money(bill.cgst)], ['SGST', money(bill.sgst)]]),
    ['Bill total', money(bill.total)],
    ['Transporter', data.transporter],
    ['LR no.', data.lr_no],
    ['Vehicle no.', data.vehicle_no],
  ].map(([label, value]) => ({ label: String(label), value: String(value ?? '') }));
}

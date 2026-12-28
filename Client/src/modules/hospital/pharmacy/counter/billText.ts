/** A saved bill as a paper receipt and as a WhatsApp message. */
import {
  formatDateTime,
  formatMoney,
  paymentMethodLabel,
  round2,
  toNumber,
} from '@hospital/billing/components/billingFormat';
import type { PrintFormat, ReceiptData } from '@shared/print';
import type { HmsInvoice } from '@hospital/types';

const plain = (value: number) => toNumber(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Nothing is owed on a cancelled bill. */
export const amountOwed = (invoice: HmsInvoice) => (invoice.cancelled_at ? 0 : toNumber(invoice.amount_due));

export function toReceipt(invoice: HmsInvoice, format: PrintFormat): ReceiptData {
  const shows = (section: string) => !format.hiddenSections.includes(section);
  const doctor = invoice.doctor_name || invoice.prescriber_name;
  const details: Array<[string, string] | false> = [
    ['Bill', invoice.invoice_no],
    ['Date', formatDateTime(invoice.created_at)],
    ['Customer', invoice.patient_name || 'Walk-in customer'],
    !!invoice.patient_uhid && ['UHID', invoice.patient_uhid],
    !!doctor && ['Doctor', doctor],
  ];
  const totals: Array<ReceiptData['totals'][number] | false> = [
    toNumber(invoice.discount_amount) > 0 && { label: 'You saved', value: plain(invoice.discount_amount) },
    shows('tax') && toNumber(invoice.tax_amount) > 0 && { label: 'GST included', value: plain(invoice.tax_amount) },
    toNumber(invoice.round_off) !== 0 && { label: 'Round off', value: plain(invoice.round_off) },
    { label: 'Total', value: formatMoney(invoice.grand_total), strong: true },
    ...(invoice.payments ?? []).map((payment) => ({
      label: `${payment.is_refund ? 'Refund' : 'Paid'}: ${paymentMethodLabel(payment.payment_method)}`,
      value: plain(payment.amount),
    })),
    amountOwed(invoice) > 0 && { label: 'Balance due', value: formatMoney(amountOwed(invoice)), strong: true },
    !!invoice.cancelled_at && { label: 'CANCELLED', value: '', strong: true },
  ];
  return {
    billNo: invoice.invoice_no,
    details: details.filter((row) => row !== false),
    lines: (invoice.items ?? []).map((item) => {
      const [, name, batch] = /^(.*?)(?: \((Batch .*)\))?$/.exec(item.description) ?? [];
      const rate = `${toNumber(item.quantity)} x ${round2(toNumber(item.unit_price)).toFixed(2)}`;
      return {
        name: name || item.description,
        note: [shows('batch') && batch, rate].filter(Boolean).join(' · '),
        amount: plain(item.line_total),
      };
    }),
    totals: totals.filter((row) => row !== false),
    payable: amountOwed(invoice),
  };
}

export function billMessage(invoice: HmsInvoice, from: string): string {
  const due = amountOwed(invoice);
  if (invoice.cancelled_at) {
    return `Hello ${invoice.patient_name || ''}`.trim() + `,\nYour bill ${invoice.invoice_no} from ${from || 'our hospital'} is cancelled.`;
  }
  return [
    `Hello ${invoice.patient_name || ''}`.trim() + ',',
    `Your bill ${invoice.invoice_no} from ${from || 'our hospital'} is ${formatMoney(invoice.grand_total)}.`,
    ...(invoice.items ?? []).map((item) => `- ${item.description} x ${toNumber(item.quantity)}: ${formatMoney(item.line_total)}`),
    due > 0 ? `Balance to pay: ${formatMoney(due)}` : 'Paid in full. Thank you.',
  ].join('\n');
}

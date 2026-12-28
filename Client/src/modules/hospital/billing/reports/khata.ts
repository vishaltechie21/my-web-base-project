import type { HmsInvoice } from '@hospital/types';
import { daysOutstanding, round2, toNumber } from '../components/billingFormat';

/** Everything one person still owes. */
export interface KhataAccount {
  id: string;
  name: string;
  uhid: string | null;
  mobile: string | null;
  due: number;
  bills: HmsInvoice[];
  /** Age in days of their oldest unpaid bill. */
  oldest: number;
}

/** One account per patient, or per mobile number for a buyer who is not a patient. */
export function khataAccounts(invoices: HmsInvoice[]): KhataAccount[] {
  const accounts = new Map<string, KhataAccount>();
  for (const invoice of invoices) {
    const id = invoice.patient_id || invoice.patient_mobile || invoice.id;
    const account = accounts.get(id) ?? {
      id,
      name: invoice.patient_name || 'Unknown',
      uhid: invoice.patient_uhid ?? null,
      mobile: invoice.patient_mobile ?? null,
      due: 0,
      bills: [],
      oldest: 0,
    };
    account.due = round2(account.due + toNumber(invoice.amount_due));
    account.bills.push(invoice);
    account.oldest = Math.max(account.oldest, daysOutstanding(invoice.invoice_date, invoice.due_date));
    accounts.set(id, account);
  }
  return [...accounts.values()].sort((a, b) => b.due - a.due);
}

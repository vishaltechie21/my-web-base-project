import type { HmsSupplier, HmsSupplierLedger } from '@hospital/types';
import { paymentMethodLabel, round2, toNumber } from '@hospital/billing/components/billingFormat';

/** The ways the database accepts for paying a supplier. */
export const SUPPLIER_PAYMENT_METHODS = ['cash', 'upi', 'netbanking', 'cheque', 'card', 'other'].map((value) => ({
  value,
  label: paymentMethodLabel(value),
}));

export interface LedgerRow {
  id: string;
  date: string;
  what: string;
  /** Raises what is owed. */
  billed: number;
  /** Lowers it: a payment, or goods sent back. */
  settled: number;
  balance: number;
  purchaseId?: string;
}

/** Bills, returns and payments in one list, newest first, with the balance after each. */
export function ledgerRows(supplier: HmsSupplier, ledger: HmsSupplierLedger): LedgerRow[] {
  const entries = [
    // First, so money paid with a bill is listed above that bill.
    ...ledger.payments.map((payment) => ({
      id: payment.id,
      date: payment.paid_on,
      at: payment.created_at,
      what: ['Paid', paymentMethodLabel(payment.payment_method), payment.reference_no].filter(Boolean).join(', '),
      billed: 0,
      settled: toNumber(payment.amount),
    })),
    ...ledger.bills.map((bill) => ({
      id: bill.id,
      date: bill.bill_date,
      at: bill.created_at,
      purchaseId: bill.id,
      what: bill.kind === 'return' ? `Return ${bill.purchase_no}` : `Bill ${bill.bill_no || bill.purchase_no}`,
      billed: bill.kind === 'return' ? 0 : toNumber(bill.grand_total),
      settled: bill.kind === 'return' ? toNumber(bill.grand_total) : 0,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));

  // Counted back from today's balance, so it is right even when old entries are left out.
  let balance = toNumber(supplier.balance);
  return entries.map(({ at: _at, ...entry }) => {
    const row = { ...entry, balance };
    balance = round2(balance - entry.billed + entry.settled);
    return row;
  });
}

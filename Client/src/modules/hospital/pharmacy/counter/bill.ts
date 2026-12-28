/** One bill being made at the counter: who it is for, what is on it, how it is paid. */
import { round2, toNumber } from '@hospital/billing/components/billingFormat';
import type { HmsCounterSale, HmsPatient, HmsPrescription } from '@hospital/types';
import type { CartLine, PricedCart } from './cart';

export type BuyerKind = 'walk_in' | 'patient' | 'prescription';
export type PayMode = 'cash' | 'upi' | 'card' | 'split' | 'credit';
export type SplitMethod = 'cash' | 'upi' | 'card';

export const SPLIT_METHODS: SplitMethod[] = ['cash', 'upi', 'card'];

export interface CounterBill {
  /** Sent with the bill, so a second click or a retry never sells twice. */
  ref: string;
  lines: CartLine[];
  discount: string;
  buyer: BuyerKind;
  patient: HmsPatient | null;
  prescription: HmsPrescription | null;
  customerName: string;
  customerMobile: string;
  customerAddress: string;
  prescriberName: string;
  payMode: PayMode;
  /** Cash handed over, to work out the change. */
  tendered: string;
  split: Record<SplitMethod, string>;
  reference: string;
}

export function emptyBill(): CounterBill {
  return {
    ref: crypto.randomUUID(),
    lines: [],
    discount: '',
    buyer: 'walk_in',
    patient: null,
    prescription: null,
    customerName: '',
    customerMobile: '',
    customerAddress: '',
    prescriberName: '',
    payMode: 'cash',
    tendered: '',
    split: { cash: '', upi: '', card: '' },
    reference: '',
  };
}

/** Only someone in the patient register can take medicine and pay later. */
export const isRegistered = (bill: CounterBill): boolean =>
  (bill.buyer === 'patient' && bill.patient !== null) || (bill.buyer === 'prescription' && bill.prescription !== null);

export function buyerName(bill: CounterBill): string {
  if (bill.buyer === 'patient') return bill.patient?.full_name ?? '';
  if (bill.buyer === 'prescription') return bill.prescription?.patient_name ?? '';
  return bill.customerName.trim();
}

export function paymentsFor(bill: CounterBill, total: number): HmsCounterSale['payments'] {
  if (bill.payMode === 'credit' || total <= 0) return [];
  const reference_no = bill.reference.trim() || undefined;
  if (bill.payMode !== 'split') {
    return [{ method: bill.payMode, amount: total, reference_no: bill.payMode === 'cash' ? undefined : reference_no }];
  }
  return SPLIT_METHODS.map((method) => ({
    method,
    amount: round2(toNumber(bill.split[method])),
    reference_no: method === 'cash' ? undefined : reference_no,
  })).filter(({ amount }) => amount > 0);
}

export function paidAmount(bill: CounterBill, total: number): number {
  return round2(paymentsFor(bill, total).reduce((sum, payment) => sum + payment.amount, 0));
}

/** The first thing to put right before this bill can be saved. */
export function billProblem(bill: CounterBill, cart: PricedCart): string | null {
  if (cart.lines.length === 0) return 'Scan or search a medicine first';
  if (cart.problem) return cart.problem;
  if (bill.buyer === 'patient' && !bill.patient) return 'Choose the patient, or change to Walk-in';
  if (bill.buyer === 'prescription' && !bill.prescription) return 'Choose the prescription, or change to Walk-in';
  if (cart.needsPrescriber) {
    if (!buyerName(bill)) return 'A Schedule H1 or X medicine needs the customer name';
    if (bill.buyer !== 'prescription' && !bill.prescriberName.trim()) return 'A Schedule H1 or X medicine needs the doctor name';
  }
  const paid = paidAmount(bill, cart.total);
  if (paid > cart.total) return 'The payment is more than the bill';
  if (paid < cart.total && !isRegistered(bill)) return 'Collect the full amount. Only a registered patient can pay later.';
  if (bill.payMode === 'cash' && bill.tendered !== '' && toNumber(bill.tendered) < cart.total) {
    return 'The cash received is less than the bill';
  }
  return null;
}

export function toSale(bill: CounterBill, cart: PricedCart): HmsCounterSale {
  const walkIn = bill.buyer === 'walk_in';
  return {
    client_ref: bill.ref,
    patient_id: bill.buyer === 'patient' ? bill.patient?.id : undefined,
    prescription_id: bill.buyer === 'prescription' ? bill.prescription?.id : undefined,
    customer_name: walkIn ? bill.customerName.trim() || undefined : undefined,
    customer_mobile: walkIn ? bill.customerMobile.trim() || undefined : undefined,
    customer_address: walkIn ? bill.customerAddress.trim() || undefined : undefined,
    prescriber_name: bill.buyer === 'prescription' ? undefined : bill.prescriberName.trim() || undefined,
    discount_percent: toNumber(bill.discount),
    items: cart.lines.map(({ line, units }) => ({
      item_id: line.itemId,
      batch_id: line.batchId || undefined,
      quantity: units,
      discount_percent: line.discount === '' ? undefined : toNumber(line.discount),
    })),
    payments: paymentsFor(bill, cart.total),
  };
}

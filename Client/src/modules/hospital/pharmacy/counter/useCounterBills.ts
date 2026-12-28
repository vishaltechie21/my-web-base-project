import { useEffect, useState } from 'react';
import { currentPrintOrganizationId } from '@shared/print/printFormatApi';
import { emptyBill, type CounterBill } from './bill';

export const BILL_SLOTS = 3;

const storageKey = () => `hms-counter-bills:${currentPrintOrganizationId()}`;

function restore(): CounterBill[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey()) ?? 'null');
    if (Array.isArray(saved) && saved.length === BILL_SLOTS) {
      return saved.map((bill: Partial<CounterBill>) => ({ ...emptyBill(), ...bill }));
    }
  } catch {
    // Unreadable, so start clean.
  }
  return Array.from({ length: BILL_SLOTS }, emptyBill);
}

/**
 * Three bills side by side, so one customer can wait while the next is served.
 * They survive a page refresh, and are forgotten when the tab is closed.
 */
export function useCounterBills() {
  const [bills, setBills] = useState(restore);
  const [active, setActive] = useState(0);

  useEffect(() => {
    sessionStorage.setItem(storageKey(), JSON.stringify(bills));
  }, [bills]);

  /** Changes the bill on screen. Pass a function when the change depends on what is there now. */
  const change = (update: Partial<CounterBill> | ((bill: CounterBill) => Partial<CounterBill>)) =>
    setBills((current) =>
      current.map((bill, index) =>
        index === active ? { ...bill, ...(typeof update === 'function' ? update(bill) : update) } : bill
      )
    );

  /** Leaves this bill waiting and opens the next empty one. False when all are in use. */
  const hold = (): boolean => {
    const free = bills.findIndex((bill, index) => index !== active && bill.lines.length === 0);
    if (free === -1) return false;
    setActive(free);
    return true;
  };

  return { bills, bill: bills[active], active, setActive, change, clear: () => change(emptyBill()), hold };
}

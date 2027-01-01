/** How old the money is that parties still owe, or are owed. No database in it. */
import { daysBetween } from '../utils/reportPeriod.js';
import { round2 } from '../utils/serviceHelpers.js';

export interface PartyEntry {
  /** Missing for the opening balance, which is older than every entry. */
  date: string | null;
  /** More than zero for a bill, less for a payment or a credit note. */
  amount: number;
}

export interface PartyAge {
  d30: number;
  d60: number;
  d90: number;
  older: number;
  /** Paid without a bill to set it against. */
  advance: number;
  balance: number;
}

type Bucket = 'd30' | 'd60' | 'd90' | 'older';
const bucketOf = (days: number): Bucket => (days <= 30 ? 'd30' : days <= 60 ? 'd60' : days <= 90 ? 'd90' : 'older');

/** Payments clear the oldest bill first, as most shops count it. */
export function ageParty(entries: PartyEntry[], today: string): PartyAge {
  const age: PartyAge = { d30: 0, d60: 0, d90: 0, older: 0, advance: 0, balance: 0 };
  let paid = entries.reduce((sum, { amount }) => sum + Math.max(0, -amount), 0);
  const bills = entries.filter(({ amount }) => amount > 0).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  for (const { date, amount } of bills) {
    const cleared = Math.min(paid, amount);
    paid -= cleared;
    const bucket = date === null ? 'older' : bucketOf(daysBetween(date, today));
    age[bucket] = round2(age[bucket] + amount - cleared);
  }
  age.advance = round2(paid);
  age.balance = round2(age.d30 + age.d60 + age.d90 + age.older - age.advance);
  return age;
}

/** Rules for the hospital money forms in Accounts. */
import { z } from 'zod';
import * as r from '@shared/validation/rules';

export const cashDepositSchema = z.object({
  'deposit-bank': r.chosen('Choose a bank ledger'),
  'deposit-amount': r.money('Amount', { exclusiveMin: true }),
});

export const payoutSchema = z.object({
  'payout-bank': r.chosen('Choose a bank ledger'),
  'payout-gross': r.money('Professional fee', { exclusiveMin: true }),
});

/** Money received, tax withheld and amount refused cannot exceed the claim. */
export const tpaSchema = (claim: number) =>
  z
    .object({
      'tpa-bank': r.chosen('Choose a bank ledger'),
      'tpa-received': r.money('Amount received'),
      'tpa-tds': r.money('TDS', { optional: true }),
      'tpa-disallowance': r.money('Disallowance', { optional: true }),
    })
    .superRefine((v, ctx) => {
      const paise = (value?: string) => Math.round(Number(value || 0) * 100);
      const total = paise(v['tpa-received']) + paise(v['tpa-tds']) + paise(v['tpa-disallowance']);
      if (total <= 0) r.issue(ctx, 'tpa-received', 'Enter the amount settled');
      else if (total > paise(String(claim)))
        r.issue(ctx, 'tpa-received', `Received + TDS + disallowance cannot exceed ₹${claim}`);
    });

import { describe, expect, it } from 'vitest';
import {
  applyRegime,
  certificateName,
  financialYearLabel,
  form16Totals,
  incomeTax,
  lastFinancialYear,
} from '../form16';
import { emptyAmounts } from '../../api/form16Api';

describe('incomeTax', () => {
  it('follows the new regime slabs of 2025-26', () => {
    expect(incomeTax(2025, 'new', 1600000)).toEqual({ tax: 120000, rebate: 0, surcharge: 0, cess: 4800 });
    expect(incomeTax(2025, 'new', 2500000)?.tax).toBe(330000);
    expect(incomeTax(2026, 'new', 1600000)?.tax).toBe(120000);
    expect(incomeTax(2024, 'new', 1500000)?.tax).toBe(140000);
  });

  it('charges nothing up to 12 lakh, and no more than the excess just above it', () => {
    expect(incomeTax(2025, 'new', 1200000)).toEqual({ tax: 60000, rebate: 60000, surcharge: 0, cess: 0 });
    expect(incomeTax(2025, 'new', 1210000)).toEqual({ tax: 61500, rebate: 51500, surcharge: 0, cess: 400 });
  });

  it('follows the old regime by age', () => {
    expect(incomeTax(2025, 'old', 500000)).toEqual({ tax: 12500, rebate: 12500, surcharge: 0, cess: 0 });
    expect(incomeTax(2025, 'old', 1000000, 30)?.tax).toBe(112500);
    expect(incomeTax(2025, 'old', 1000000, 65)?.tax).toBe(110000);
    expect(incomeTax(2025, 'old', 1000000, 82)?.tax).toBe(100000);
  });

  it('adds surcharge above 50 lakh, with marginal relief just over it', () => {
    expect(incomeTax(2025, 'new', 6000000)?.surcharge).toBe(138000);
    // Tax is 10,83,000 on 50,10,000 and 10,80,000 on 50,00,000: only 10,000 more may be due.
    expect(incomeTax(2025, 'new', 5010000)?.surcharge).toBe(7000);
  });

  it('does not guess for a year it has no rates for', () => {
    expect(incomeTax(2031, 'new', 1600000)).toBeNull();
  });
});

describe('form16Totals', () => {
  const amounts = {
    ...emptyAmounts(),
    salary: 1200000,
    exemptHra: 100000,
    standardDeduction: 50000,
    professionalTax: 2500,
    houseProperty: -300000,
    d80C: 180000,
    d80CCD2: 40000,
  };

  it('allows and caps the old regime deductions', () => {
    const totals = form16Totals(applyRegime(amounts, 'old'));
    expect(totals.salaryIncome).toBe(1047500);
    expect(totals.grossTotalIncome).toBe(847500);
    expect(totals.taxableIncome).toBe(657500);
  });

  it('leaves them out under the new regime', () => {
    const totals = form16Totals(applyRegime(amounts, 'new'));
    expect(totals.exemptions).toBe(0);
    expect(totals.taxableIncome).toBe(1110000);
  });
});

it('names the year and the certificate', () => {
  expect(lastFinancialYear(new Date(2026, 11, 27))).toBe(2025);
  expect(lastFinancialYear(new Date(2027, 1, 1))).toBe(2025);
  expect(financialYearLabel(2099)).toBe('2099-00');
  expect(certificateName(2025)).toBe('Form 16');
  expect(certificateName(2026)).toBe('Form 130');
});

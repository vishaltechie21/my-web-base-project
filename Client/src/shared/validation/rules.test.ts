import { describe, expect, it } from 'vitest';
import { ageFromDob } from './dates';
import * as r from './rules';
import { tpaSchema } from '../../modules/accounts/hospital/schemas';
import { leaveSchema, patientSchema, paymentSchema } from '../../modules/hospital/shared/validation/schemas';
import { errorsOf } from './useFormValidation';

const NOW = new Date(2026, 11, 26);

describe('ageFromDob', () => {
  it('counts completed years around the birthday', () => {
    expect(ageFromDob('2000-12-26', NOW)).toBe(26);
    expect(ageFromDob('2000-12-27', NOW)).toBe(25);
    expect(ageFromDob('2026-12-26', NOW)).toBe(0);
  });
  it('is null for blank or future dates', () => {
    expect(ageFromDob('', NOW)).toBeNull();
    expect(ageFromDob('2027-01-01', NOW)).toBeNull();
  });
});

describe('field rules', () => {
  const ok = (schema: { safeParse: (v: string) => { success: boolean } }, v: string) => schema.safeParse(v).success;

  it('mobile matches what the server accepts', () => {
    expect(ok(r.mobile, '9876543210')).toBe(true);
    expect(ok(r.mobile, '+91 98765 43210')).toBe(true);
    expect(ok(r.mobile, '09876543210')).toBe(false);
    expect(ok(r.mobile, '12345')).toBe(false);
    expect(ok(r.optionalMobile, '')).toBe(true);
  });
  it('money, age and date of birth', () => {
    expect(ok(r.money('Fee'), '10.50')).toBe(true);
    expect(ok(r.money('Fee'), '10.555')).toBe(false);
    expect(ok(r.money('Fee'), '-1')).toBe(false);
    expect(ok(r.age, '131')).toBe(false);
    expect(ok(r.age, '4.5')).toBe(false);
    expect(ok(r.dateOfBirth, '2999-01-01')).toBe(false);
    expect(ok(r.dateOfBirth, '1800-01-01')).toBe(false);
  });
});

describe('form schemas', () => {
  const patient = {
    full_name: 'Asha Rai', mobile: '9876543210', alternate_mobile: '', whatsapp_number: '',
    email: '', postal_code: '', date_of_birth: '', age_years: '', contacts: [],
  };
  it('a patient needs a date of birth or an age', () => {
    expect(errorsOf(patientSchema, patient).age_years).toBeDefined();
    expect(errorsOf(patientSchema, { ...patient, age_years: '30' })).toEqual({});
    expect(errorsOf(patientSchema, { ...patient, date_of_birth: '1990-05-01' })).toEqual({});
  });
  it('payments and claims cannot exceed the limit', () => {
    expect(errorsOf(paymentSchema(100), { 'payment-amount': '100.01' })['payment-amount']).toBeDefined();
    expect(
      errorsOf(tpaSchema(100), { 'tpa-bank': 'b', 'tpa-received': '90', 'tpa-tds': '10', 'tpa-disallowance': '' })
    ).toEqual({});
    expect(
      errorsOf(tpaSchema(100), { 'tpa-bank': 'b', 'tpa-received': '90', 'tpa-tds': '10.01', 'tpa-disallowance': '' })
    ).toHaveProperty('tpa-received');
  });
  it('a half day needs times in order', () => {
    const leave = { 'leave-start': '2027-01-02', 'leave-end': '', halfDay: true, 'leave-start-time': '13:00', 'leave-end-time': '09:00' };
    expect(errorsOf(leaveSchema, leave)).toHaveProperty('leave-end-time');
  });
});

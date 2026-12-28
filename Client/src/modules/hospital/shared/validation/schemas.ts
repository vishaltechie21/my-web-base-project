/**
 * The rules for every hospital form, in one place.
 *
 * A form keys its values by each field's `htmlFor` id, so the message lands
 * under the right field without any wiring. The patient schema is keyed by
 * state names because the patient fields pass their errors themselves.
 */
import { z } from 'zod';
import { validatePasswordLength } from '@shared/utils/inputSanitizers';
import * as r from '@shared/validation/rules';

const contact = z.object({
  name: r.required('Contact name', 120),
  phone: r.mobile,
  relation: r.required('Contact relation', 60),
});

export const patientSchema = z
  .object({
    full_name: r.personName,
    mobile: r.mobile,
    alternate_mobile: r.optionalMobile,
    whatsapp_number: r.optionalMobile,
    email: r.optionalEmail,
    postal_code: r.optionalPincode,
    date_of_birth: r.dateOfBirth,
    age_years: r.age,
    contacts: z.array(contact),
  })
  .superRefine((v, ctx) => {
    if (!v.date_of_birth && !v.age_years.trim()) {
      r.issue(ctx, 'date_of_birth', 'Give either a date of birth or an age');
      r.issue(ctx, 'age_years', 'Give either a date of birth or an age');
    }
  });

export const departmentSchema = z.object({
  'department-name': r.required('Department name', 120),
  'department-code': r.optionalCode,
  'department-phone': r.optionalPhone,
  'department-location': r.text('Location', 120),
  'department-fee': r.money('Consultation fee', { optional: true }),
});

export const wardSchema = z.object({
  'ward-name': r.required('Ward name', 120),
  'ward-code': r.optionalCode,
  'ward-phone': r.optionalPhone,
});

export const bedSchema = z.object({
  'bed-ward': r.chosen('Choose a ward'),
  'bed-number': r.required('Bed number', 20),
  'bed-charge': r.money('Daily charge'),
});

export const admitSchema = z.object({
  'admit-patient': r.chosen('Choose a patient'),
  'admit-expected': r.date('Expected discharge', { optional: true, notPast: true }),
});

export const transferSchema = z.object({ 'transfer-bed': r.chosen('Choose a destination bed') });

export const labTestSchema = z.object({
  'test-name': r.required('Test name', 160),
  'test-code': r.optionalCode,
  'test-price': r.money('Price'),
  'test-turnaround': r.number('Turnaround hours', { min: 0, exclusiveMin: true, integer: true, max: 8760 }),
});

export const labOrderSchema = z.object({
  'lab-order-patient': r.chosen('Pick the patient this order is for'),
  'lab-order-tests': r.chosen('Add at least one test to the order'),
  'lab-order-discount': r.percent('Discount'),
});

export const inventoryItemSchema = z.object({
  'item-name': r.required('Item name', 160),
  'item-unit': r.required('Dispensing unit', 40),
  'item-reorder': r.number('Reorder level', { integer: true, optional: true }),
  'item-units-strip': r.number('Units per strip', { min: 1, integer: true, optional: true }),
  'item-strips-box': r.number('Strips per box', { min: 1, integer: true, optional: true }),
  'item-hsn': r.optionalHsn,
  'item-gst': r.percent('GST rate'),
});

export const receiveStockSchema = z
  .object({
    'batch-item': r.chosen('Pick the item this batch belongs to'),
    'batch-number': r.required('Batch number', 60),
    'batch-expiry': r.date('Expiry date', { optional: true, notPast: true }),
    'batch-quantity': r.number('Quantity received', { exclusiveMin: true, integer: true }),
    'batch-received': r.date('Received date', { optional: true, notFuture: true }),
    // Per tablet, so a strip price can need more than two decimals.
    'batch-cost': r.number('Cost price', { optional: true }),
    'batch-mrp': r.number('MRP', { optional: true }),
  })
  .superRefine((v, ctx) => {
    if (v['batch-expiry'] && v['batch-received'] && v['batch-expiry'] < v['batch-received'])
      r.issue(ctx, 'batch-expiry', 'Expiry date is before the received date');
  });

export const prescriptionSchema = z.object({
  'prescription-patient': r.chosen('Select a patient'),
  'prescription-date': r.date('Prescribed on', { notFuture: true }),
  // Blank means none; the database refuses zero.
  'prescription-follow-up': r.number('Follow-up days', { min: 1, max: 3650, integer: true, optional: true }),
});

export const invoiceSchema = z
  .object({
    'invoice-patient': r.chosen('Select a patient'),
    'invoice-date': r.date('Invoice date'),
    'invoice-due-date': r.date('Due date', { optional: true }),
    'invoice-discount-value': r.money('Discount', { optional: true }),
    'invoice-round-off': r.number('Round off', { min: -100, max: 100, optional: true }),
    discountMode: z.string(),
    subtotal: z.number(),
  })
  .superRefine((v, ctx) => {
    if (v['invoice-due-date'] && v['invoice-due-date'] < v['invoice-date'])
      r.issue(ctx, 'invoice-due-date', 'Due date cannot be before the invoice date');
    const discount = Number(v['invoice-discount-value'] || 0);
    if (v.discountMode === 'percent' && discount > 100)
      r.issue(ctx, 'invoice-discount-value', 'Discount cannot be more than 100%');
    else if (v.discountMode === 'amount' && discount > v.subtotal)
      r.issue(ctx, 'invoice-discount-value', 'Discount cannot be more than the subtotal');
  });

/** `limit` is the balance due, or for a refund the amount already paid. */
export const paymentSchema = (limit: number) =>
  z.object({
    'payment-amount': r.money('Amount', { exclusiveMin: true, max: limit }),
  });

export const leaveSchema = z
  .object({
    'leave-start': r.date('Start date'),
    'leave-end': r.date('End date', { optional: true }),
    halfDay: z.boolean(),
    'leave-start-time': z.string(),
    'leave-end-time': z.string(),
  })
  .superRefine((v, ctx) => {
    if (v['leave-end'] && v['leave-end'] < v['leave-start'])
      r.issue(ctx, 'leave-end', 'End date must not be earlier than start date');
    if (!v.halfDay) return;
    const from = v['leave-start-time'];
    const to = v['leave-end-time'];
    if (!from) r.issue(ctx, 'leave-start-time', 'A half day needs a start time');
    if (!to) r.issue(ctx, 'leave-end-time', 'A half day needs an end time');
    else if (to <= from) r.issue(ctx, 'leave-end-time', 'End time must be later than start time');
  });

export const weeklyWindowSchema = (day: number) =>
  z
    .object({
      [`start-${day}`]: r.chosen('Enter a start time'),
      [`end-${day}`]: r.chosen('Enter an end time'),
      [`slot-${day}`]: r.number('Slot length', { min: 5, max: 240, integer: true }),
      [`max-${day}`]: r.number('Patients per slot', { min: 1, max: 1000, integer: true }),
    })
    .superRefine((v, ctx) => {
      const start = String(v[`start-${day}`]);
      const end = String(v[`end-${day}`]);
      if (start && end && end <= start)
        r.issue(ctx, `end-${day}`, 'End time must be later than start time');
    });

const password = z.string().superRefine((value, ctx) => {
  const message = validatePasswordLength(value);
  if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
});

export const staffLoginSchema = (isNew: boolean) =>
  z.object({
    'staff-role': r.chosen('Choose a role'),
    'staff-name': r.required('Name', 120),
    'staff-phone': r.optionalMobile,
    ...(isNew ? { 'staff-email': r.email, 'staff-password': password } : {}),
  });

export const resetPasswordSchema = z.object({ 'staff-new-password': password });

export const clinicalSchema = z.object({
  experience_years: r.number('Experience', { max: 80, integer: true, optional: true }),
  consultation_fee: r.money('Consultation fee', { optional: true }),
  follow_up_fee: r.money('Follow-up fee', { optional: true }),
  follow_up_window_days: r.number('Follow-up window', { max: 3650, integer: true, optional: true }),
  default_slot_minutes: r.number('Slot length', { min: 5, max: 240, integer: true, optional: true }),
});

export const bookingSchema = z.object({
  'book-patient': r.chosen('Choose a patient'),
  'book-doctor': r.chosen('Select a doctor'),
  'book-date': r.date('Date', { notPast: true }),
  'book-slot': r.chosen('Pick a time slot'),
  'book-reason': r.text('Reason', 500),
});

import { describe, expect, it } from 'vitest';
import type { Bill, GstSettings } from './billTypes';
import type { FactoryDocument } from './factoryTypes';
import { ewayReminder, ewayRows, pinCodeOf } from './ewayBill';
import { boxLabels, cartonCount, totalLabels } from './labels';
import { canBeSent, paperMessage, phoneFor } from './paperMessage';

const gst: GstSettings = { scheme: 'regular', gstin: '09ABCDE1234F1ZY', state_code: '09', rules: [], eway_limit: 50000 };
const bill = {
  no: 'INV-1', title: 'Tax Invoice', date: '2026-12-31', scheme: 'regular', is_interstate: true, total: 52500, taxable: 50000, igst: 2500, cgst: 0, sgst: 0,
  seller: { gstin: gst.gstin, state_code: '09', state: 'Uttar Pradesh' }, party: { name: 'Delhi Mart', address: 'Karol Bagh, Delhi 110 005', state: 'Delhi' }, place: { state_code: '07', state: 'Delhi' },
  lines: [{ item_id: 'a', name: 'Shirt Blue', hsn: '6205', unit: 'pcs', qty: 100, rate: 500, taxable: 50000, gst_rate: 5, cgst: 0, sgst: 0, igst: 2500 }],
} as unknown as Bill;
const paper = (over: Partial<FactoryDocument> = {}) =>
  ({
    id: '1', kind: 'dispatch', doc_no: 'DC-1', doc_date: '2026-12-31', due_date: null, status: 'done', party: 'Delhi Mart', party_ledger_id: 'c1', total_amount: 50000, bill, data: { vehicle_no: 'UP80 AB 1234', cartons: 4 },
    items: { a: { code: 'P-1', name: 'Shirt Blue', unit: 'pcs', sizes: 'M, L' } },
    lines: [{ line: 1, item_id: 'a', size: 'M', qty: 60 }, { line: 2, item_id: 'a', size: 'L', qty: 40 }],
    ...over,
  }) as unknown as FactoryDocument;

describe('e-way bill', () => {
  it('reminds above the limit, until the number is there', () => {
    expect(ewayReminder(paper(), gst)).toMatch(/above ₹50,000\. An e-way bill/);
    expect(ewayReminder(paper(), { ...gst, eway_limit: 100000 })).toBeNull();
    expect(ewayReminder(paper({ data: { eway_no: '123456789012' } }), gst)).toBeNull();
    expect(ewayReminder(paper({ bill: null }), gst)).toBeNull();
  });

  it('reminds for job work in another state, whatever it is worth', () => {
    const challan = (gstin?: string) => paper({ kind: 'jobwork_out', status: 'open', bill: undefined, job_worker: { name: 'Salim', gstin } });
    expect(ewayReminder(challan('07AAACA1111A1ZU'), gst)).toMatch(/another state/);
    expect(ewayReminder(challan('09AAACA1111A1ZQ'), gst)).toBeNull();
    expect(ewayReminder(challan(), gst)).toBeNull();
  });

  it('finds the PIN code in an address, and never a phone number', () => {
    expect(pinCodeOf('12 MG Road, Agra 282001')).toBe('282001');
    expect(pinCodeOf('Karol Bagh, Delhi 110 005')).toBe('110005');
    expect(pinCodeOf('Agra, phone 9876543210')).toBeNull();
    expect(pinCodeOf(null)).toBeNull();
  });

  it('gives what the portal asks, and shows what is missing', () => {
    const rows = Object.fromEntries(ewayRows(paper(), { name: 'Asha Garments', address: 'Sector 5\nNoida' }).map(({ label, value }) => [label, value]));
    expect(rows).toMatchObject({ 'Document date': '31/12/2026', 'To GSTIN': 'URP', 'To PIN code': '110005', 'From PIN code': '', 'From address': 'Sector 5, Noida', 'Item 1 GST': 'IGST 5%', IGST: '2500.00', 'Bill total': '52500.00', 'Vehicle no.': 'UP80 AB 1234', Transporter: '' });
    expect(ewayRows(paper({ bill: null }), { name: '', address: '' })).toEqual([]);
  });
});

describe('WhatsApp message', () => {
  it('says what was sent, with sizes, bill and transport', () => {
    expect(paperMessage(paper(), 'Dispatch', undefined, 'Asha Garments')).toBe(
      ['*Asha Garments*', 'Your goods are sent', 'Dispatch DC-1, 31 Dec 2026', '- Shirt Blue, 100 pcs (M: 60, L: 40)', 'Bill INV-1: ₹52,500.00', 'Cartons: 4', 'Vehicle: UP80 AB 1234'].join('\n'),
    );
  });

  it('never tells a job worker who the customer is, nor money', () => {
    const text = paperMessage(paper({ kind: 'jobwork_out', bill: undefined, data: { stage: 'Sewing' }, due_date: '2027-01-15' }), 'Job work challan', 'Back by', '');
    expect(text).not.toMatch(/Delhi Mart|₹/);
    expect(text).toMatch(/Work: Sewing[\s\S]*Back by: 15 Jan 2027/);
  });

  it('is only for papers somebody outside waits for', () => {
    expect([paper(), paper({ status: 'cancelled' }), paper({ kind: 'production' })].map(canBeSent)).toEqual([true, false, false]);
    expect(phoneFor(paper(), { suppliers: [], customers: [{ id: 'c1', name: 'Delhi Mart', phone: '98765 43210' }] })).toBe('98765 43210');
  });
});

describe('labels', () => {
  it('has one row for each size, also when a size is on two lines', () => {
    const lines = [...paper().lines, { line: 3, item_id: 'a', size: 'M', qty: 5 }];
    const rows = boxLabels(paper({ lines, kind: 'work_order', doc_no: 'WO-1' }), { a: { mrp: 999, bis_standard: null, bis_licence: null } });
    expect(rows.map(({ code, count, batch, details }) => [code, count, batch, details.mrp])).toEqual([['P-1-M', 65, 'WO-1', 999], ['P-1-L', 40, 'WO-1', 999]]);
  });

  it('counts cartons and stickers', () => {
    expect([cartonCount(paper()), cartonCount(paper({ data: {} }))]).toEqual([4, 1]);
    expect(totalLabels(['3', '', '-2', '1.9', 'x'])).toBe(4);
  });
});

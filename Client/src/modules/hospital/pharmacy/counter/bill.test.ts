import { describe, expect, it } from 'vitest'
import { resolvePrintFormat } from '@shared/print/printFormat'
import type { HmsCounterItem, HmsInvoice, HmsPatient, HmsPrescription } from '@hospital/types'
import { billProblem, emptyBill, paymentsFor, toSale, type CounterBill } from './bill'
import { billMessage, toReceipt } from './billText'
import { newLine, priceCart } from './cart'

const item: HmsCounterItem = {
  id: 'i1', name: 'Azee 500', composition: null, manufacturer: null, sku: null, barcode: null, rack_location: null,
  schedule_type: 'H1', is_prescription_required: true, unit: 'tablet', units_per_strip: 3, gst_rate: 5, reorder_level: 0,
  batches: [{ id: 'b1', batch_number: 'Z1', expiry_date: '2090-01-01', quantity: 30, mrp: 40, label_no: 1 }],
}
const make = (changes: Partial<CounterBill>) => ({ ...emptyBill(), lines: [newLine(item, { byStrip: true })], ...changes })
const priced = (bill: CounterBill) => priceCart(bill.lines, new Map([[item.id, item]]), bill.discount)
const problem = (changes: Partial<CounterBill>) => {
  const bill = make(changes)
  return billProblem(bill, priced(bill))
}

describe('billProblem', () => {
  const named = { customerName: 'Asha', prescriberName: 'Dr Rao' }
  it('asks for names on a Schedule H1 medicine', () => {
    expect(problem({})).toContain('customer name')
    expect(problem({ customerName: 'Asha' })).toContain('doctor name')
    expect(problem(named)).toBeNull()
    expect(problem({ buyer: 'prescription', prescription: { id: 'rx', patient_name: 'Asha' } as HmsPrescription })).toBeNull()
  })
  it('gives credit to registered patients only', () => {
    expect(problem({ ...named, payMode: 'credit' })).toContain('registered patient')
    expect(problem({ prescriberName: 'Dr Rao', payMode: 'credit', buyer: 'patient', patient: { id: 'p', full_name: 'Asha' } as HmsPatient })).toBeNull()
  })
  it('checks the money', () => {
    expect(problem({ ...named, tendered: '100' })).toContain('less than the bill')
    expect(problem({ ...named, payMode: 'split', split: { cash: '100', upi: '30', card: '' } })).toContain('more than the bill')
    expect(problem({ ...named, payMode: 'split', split: { cash: '100', upi: '20', card: '' } })).toBeNull()
  })
})

it('sends tablets, not strips, and leaves the other buyer out', () => {
  const bill = make({ customerName: 'Asha', prescriberName: 'Dr Rao', patient: { id: 'old' } as HmsPatient, payMode: 'upi', reference: 'T1' })
  const sale = toSale(bill, priced(bill))
  expect(sale.items).toEqual([{ item_id: 'i1', batch_id: undefined, quantity: 3, discount_percent: undefined }])
  expect(sale.patient_id).toBeUndefined()
  expect(sale.payments).toEqual([{ method: 'upi', amount: 120, reference_no: 'T1' }])
  expect(paymentsFor({ ...bill, payMode: 'credit' }, 120)).toEqual([])
})

it('writes the receipt and the message', () => {
  const invoice = {
    invoice_no: 'INV1', created_at: '2026-01-01T05:00:00Z', patient_name: 'Asha', prescriber_name: 'Dr Rao', discount_amount: 0,
    tax_amount: 5.71, round_off: 0, grand_total: 120, amount_due: 20,
    items: [{ description: 'Azee 500 (Batch Z1, Exp 01/90)', quantity: 3, unit_price: 40, line_total: 120 }],
    payments: [{ payment_method: 'cash', amount: 100, is_refund: false }],
  } as unknown as HmsInvoice
  const receipt = toReceipt(invoice, resolvePrintFormat('hospital_receipt', undefined))
  expect(receipt.lines).toEqual([{ name: 'Azee 500', note: 'Batch Z1, Exp 01/90 · 3 x 40.00', amount: '120.00' }])
  expect(receipt.totals.map((row) => row.label)).toEqual(['GST included', 'Total', 'Paid: Cash', 'Balance due'])
  expect(receipt.payable).toBe(20)
  expect(billMessage(invoice, 'City Hospital')).toContain('Balance to pay: ₹20.00')

  const cancelled = { ...invoice, cancelled_at: '2026-12-27T10:00:00Z' }
  const cancelledReceipt = toReceipt(cancelled, resolvePrintFormat('hospital_receipt', undefined))
  expect(cancelledReceipt.totals.map((row) => row.label)).not.toContain('Balance due')
  expect(cancelledReceipt.payable).toBe(0)
  expect(billMessage(cancelled, 'City Hospital')).toMatch(/is cancelled\.$/)
})

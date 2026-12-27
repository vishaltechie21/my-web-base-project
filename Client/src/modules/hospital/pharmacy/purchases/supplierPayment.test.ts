import { expect, it } from 'vitest'
import type { HmsSupplier, HmsSupplierLedger } from '@hospital/types'
import { ledgerRows } from './supplierPayment'

it('counts the balance back from today', () => {
  const supplier = { opening_balance: 100, balance: 640 } as HmsSupplier
  const ledger = {
    bills: [
      { id: '1', kind: 'purchase', purchase_no: 'P1', bill_no: 'S1', bill_date: '2026-01-01', grand_total: 1000, created_at: 'a' },
      { id: '2', kind: 'return', purchase_no: 'D1', bill_no: null, bill_date: '2026-01-03', grand_total: 60, created_at: 'c' },
    ],
    payments: [{ id: '3', amount: 400, payment_method: 'cash', reference_no: null, paid_on: '2026-01-02', notes: null, created_at: 'b' }],
  } as HmsSupplierLedger
  expect(ledgerRows(supplier, ledger).map((row) => [row.id, row.balance])).toEqual([['2', 640], ['3', 700], ['1', 1100]])
})

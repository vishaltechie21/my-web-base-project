import { expect, it } from 'vitest'
import type { HmsInvoice } from '@hospital/types'
import { khataAccounts } from './khata'

it('adds up what each person owes, biggest first', () => {
  const bill = (changes: object) => ({ invoice_date: '2026-01-01', due_date: null, patient_id: null, ...changes }) as HmsInvoice
  const accounts = khataAccounts([
    bill({ id: '1', patient_id: 'p', patient_name: 'Asha', amount_due: 10.1 }),
    bill({ id: '2', patient_id: 'p', patient_name: 'Asha', amount_due: 20.2 }),
    bill({ id: '3', patient_name: 'Ravi', patient_mobile: '98', amount_due: 50 }),
    bill({ id: '4', patient_name: 'No number', amount_due: 5 }),
    bill({ id: '5', patient_name: 'No number', amount_due: 5 }),
  ])
  // Two people with no number are not assumed to be the same person.
  expect(accounts.map(({ name, due, bills }) => [name, due, bills.length])).toEqual([['Ravi', 50, 1], ['Asha', 30.3, 2], ['No number', 5, 1], ['No number', 5, 1]])
})

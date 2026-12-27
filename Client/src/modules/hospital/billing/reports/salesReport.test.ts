import { expect, it } from 'vitest'
import { groupDaily, gstByRate } from './salesReport'

const days = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ day: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10), billed: 100, collected: 50.1, bills: 2 }))

it('shows days, then weeks, then months as the period grows', () => {
  expect(groupDaily(days(31)).unit).toBe('day')
  const weeks = groupDaily(days(60))
  expect(weeks.unit).toBe('week')
  expect(weeks.rows[0]).toMatchObject({ label: '29 Dec', billed: 400 })
  const months = groupDaily(days(365))
  expect(months.rows).toHaveLength(12)
  expect(months.rows[1]).toMatchObject({ label: 'Feb 26', billed: 2800, collected: 1402.8, bills: 56 })
})

it('splits tax into two halves that add back up', () => {
  const [row] = gstByRate([{ gst_rate: 5, hsn_code: 'a', quantity: 1, taxable: 20, tax: 1 }, { gst_rate: 5, hsn_code: 'b', quantity: 1, taxable: 1, tax: 0.05 }])
  expect(row).toMatchObject({ rate: 5, taxable: 21, tax: 1.05 })
  expect(row.cgst + row.sgst).toBeCloseTo(1.05)
})

import { expect, it } from 'vitest'
import type { HmsInventoryItem } from '@hospital/types'
import { readWorkbookRows } from '@shared/utils/readWorkbook'
import { linesFromRows, newPurchaseLine, parseExpiry, pricePurchase, purchaseItems } from './purchaseLines'

const dolo = { id: 'a', name: 'Dolo 650', units_per_strip: 15, gst_rate: 5, barcode: '08901234567890' } as HmsInventoryItem
const items = new Map([['a', dolo]])

it('reads expiry the ways it is printed', () => {
  expect(parseExpiry('12/27')).toBe('2027-12-31')
  expect(parseExpiry('02-2028')).toBe('2028-02-29')
  expect(parseExpiry('Feb-27')).toBe('2027-02-28')
  expect(parseExpiry('0627')).toBe('2027-06-30')
  expect(parseExpiry('15/06/2027')).toBe('2027-06-15')
  expect(parseExpiry('2027-06-15')).toBe('2027-06-15')
  expect(parseExpiry('13/27')).toBeNull()
  expect(parseExpiry('31/02/2027')).toBeNull()
  expect(parseExpiry('soon')).toBeNull()
})

it('prices strips and stores tablets', () => {
  const line = newPurchaseLine({ itemId: 'a', batch: 'B1', expiry: '12/27', quantity: '10', free: '1', rate: '100', mrp: '130', discount: '10', gst: '5', byStrip: true })
  const bill = pricePurchase([line], items, '2026-01-01')
  expect(bill).toMatchObject({ taxable: 900, tax: 45, total: 945 })
  expect(bill.lines[0].problem).toBeNull()
  const [saved] = purchaseItems([line], items)
  expect(saved).toMatchObject({ quantity: 150, free_quantity: 15, mrp: 8.6667, expiry_date: '2027-12-31' })
  expect(saved.quantity * saved.rate).toBeCloseTo(1000, 4)
})

it('names what is wrong with a line', () => {
  const good = { itemId: 'a', batch: 'B', quantity: '1', mrp: '1' }
  const problem = (changes: object) => pricePurchase([newPurchaseLine({ ...good, ...changes })], items, '2026-06-01').lines[0].problem
  expect(problem({})).toBeNull()
  expect(problem({ expiry: '05/26' })).toMatch(/expired/)
  expect(problem({ expiry: '06/26' })).toBeNull()
  expect(problem({ itemId: '', importedName: 'Xyz' })).toMatch(/Xyz/)
})

it('finds the columns of a supplier file below its title rows', async () => {
  const csv = [
    'Sharma Medicals,,,,,,,,,',
    'Product Name,HSN,Batch No,Exp,Qty,Free,PTR,MRP,Disc%,CGST%,SGST%,GST Amt',
    'DOLO-650,3004,DL12,12/27,10,1,"1,100.50",130,5,2.5,2.5,45',
    'New Syrup,3004,NS1,Jan-28,2,,50,80,,6,6,1',
    'Total,,,,12,,,,,,,46',
  ].join('\n')
  const rows = await readWorkbookRows(new File([csv], 'bill.csv'))
  const lines = linesFromRows(rows, [dolo])
  expect(lines).toHaveLength(2)
  expect(lines[0]).toMatchObject({ itemId: 'a', batch: 'DL12', expiry: '12/27', quantity: '10', free: '1', rate: '1100.50', mrp: '130', discount: '5', gst: '5', byStrip: true })
  expect(lines[1]).toMatchObject({ itemId: '', importedName: 'New Syrup', batch: 'NS1', gst: '12' })
  expect(linesFromRows([['a', 'b']], [dolo])).toEqual([])
})

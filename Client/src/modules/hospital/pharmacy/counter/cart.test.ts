import { describe, expect, it } from 'vitest'
import type { HmsCounterItem, HmsPrescription } from '@hospital/types'
import { addToCart, afterSale, dispenseBlock, findByCode, matchPrescribed, newLine, priceCart, searchItems, stockOf, substitutesFor } from './cart'

const item = (changes: Partial<HmsCounterItem>): HmsCounterItem => ({
  id: 'dolo', name: 'Dolo 650', composition: 'Paracetamol 650mg', manufacturer: null, sku: null, barcode: '8901234567890',
  rack_location: 'A-1', schedule_type: 'none', is_prescription_required: false, unit: 'tablet', units_per_strip: 10,
  gst_rate: 5, reorder_level: 10, batches: [], ...changes,
})
const batch = (id: string, expiry: string, quantity: number, mrp: number, label = 1) =>
  ({ id, batch_number: id, expiry_date: expiry, quantity, mrp, label_no: label })

const dolo = item({ batches: [batch('old', '2020-01-01', 50, 1), batch('soon', '2090-01-01', 5, 2, 41), batch('later', '2091-01-01', 100, 2.155, 42)] })
const calpol = item({ id: 'calpol', name: 'Calpol 650', composition: 'paracetamol  650 MG', barcode: null, batches: [batch('c', '2090-01-01', 10, 1.5, 7)] })
const items = [dolo, calpol]
const byId = new Map(items.map((row) => [row.id, row]))

describe('priceCart', () => {
  it('bills a strip at its printed price, tax included', () => {
    const line = newLine(dolo, { batchId: 'later', byStrip: true })
    const cart = priceCart([line], byId, '')
    expect(cart.lines[0].units).toBe(10)
    expect(cart).toMatchObject({ gross: 21.55, total: 22, roundOff: 0.45, tax: 1.03, problem: null })
  })
  it('sells the batch that expires first, then the next, and never an expired one', () => {
    const cart = priceCart([newLine(dolo, { quantity: '7' })], byId, '')
    expect(cart.lines[0].taken.map(({ batch: b, quantity }) => [b.id, quantity])).toEqual([['soon', 5], ['later', 2]])
    expect(stockOf(dolo)).toBe(105)
  })
  it('stops at what is in stock, across lines', () => {
    expect(priceCart([newLine(calpol, { quantity: '11' })], byId, '').problem).toBe('Calpol 650: Only 10 tablet in stock')
    const two = [newLine(calpol, { quantity: '6' }), newLine(calpol, { batchId: 'c', quantity: '6' })]
    expect(priceCart(two, byId, '').problem).toBe('Calpol 650: Only 4 tablet in stock')
  })
  it('totals the quantity typed, even when stock is short', () => {
    const cart = priceCart([newLine(calpol, { quantity: '50' })], byId, '10')
    expect(cart).toMatchObject({ gross: 75, discount: 7.5, problem: 'Calpol 650: Only 10 tablet in stock' })
    expect(cart.lines[0].total).toBe(67.5)
    expect(cart.lines[0].taken.map(({ quantity }) => quantity)).toEqual([10])
  })
  it('lets a line set its own discount', () => {
    const cart = priceCart([newLine(calpol, { quantity: '10' }), newLine(dolo, { quantity: '5', discount: '0' })], byId, '10')
    expect(cart).toMatchObject({ gross: 25, discount: 1.5, total: 24 })
  })
  it('asks for the doctor on a Schedule H1 bill', () => {
    const h1 = item({ id: 'h1', schedule_type: 'H1', batches: dolo.batches })
    expect(priceCart([newLine(h1)], new Map([['h1', h1]]), '').needsPrescriber).toBe(true)
  })
})

it('adds one more when the same code is scanned again', () => {
  const lines = addToCart(addToCart([], dolo), dolo)
  expect(lines).toHaveLength(1)
  expect(lines[0].quantity).toBe('2')
  expect(addToCart(lines, dolo, 'later')).toHaveLength(2)
})

it('finds a medicine by pack code, our sticker or a 2D code', () => {
  expect(findByCode(items, '08901234567890')).toEqual({ item: dolo, batchId: '' })
  expect(findByCode(items, 'b7')).toEqual({ item: calpol, batchId: 'c' })
  expect(findByCode(items, '(01)08901234567890(10)later')).toEqual({ item: dolo, batchId: 'later' })
  expect(findByCode(items, '999')).toBeNull()
})

it('searches by name and salt, and offers other brands of the same salt', () => {
  expect(searchItems(items, 'cal').map((row) => row.id)).toEqual(['calpol'])
  expect(searchItems(items, '650 para')).toHaveLength(2)
  expect(substitutesFor(items, dolo).map((row) => row.id)).toEqual(['calpol'])
})

it('matches a prescribed medicine by link, name, then part of the name', () => {
  expect(matchPrescribed(items, 'anything', 'calpol')).toBe(calpol)
  expect(matchPrescribed(items, 'dolo 650', null)).toBe(dolo)
  expect(matchPrescribed(items, 'Dolo', null)).toBe(dolo)
  expect(matchPrescribed(items, 'Amoxy', null)).toBeUndefined()
})

it('blocks a prescription with nothing left to dispense', () => {
  const rx = (status: string, ...given: boolean[]) =>
    ({ status, items: given.map((is_dispensed) => ({ is_dispensed })) }) as HmsPrescription
  expect(dispenseBlock(rx('active', true, false))).toBeNull()
  expect(dispenseBlock(rx('active'))).toBeNull()
  expect(dispenseBlock(rx('active', true, true))?.title).toBe('Already dispensed')
  expect(dispenseBlock(rx('completed', false))?.title).toBe('Already dispensed')
  expect(dispenseBlock(rx('cancelled', false))?.title).toBe('Prescription cancelled')
})

it('takes sold stock off the screen', () => {
  const [after] = afterSale(items, priceCart([newLine(dolo, { quantity: '7' })], byId, ''))
  expect(stockOf(after)).toBe(98)
})

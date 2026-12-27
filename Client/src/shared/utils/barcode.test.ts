import { describe, expect, it } from 'vitest'
import { barcodePath, comparableBarcode, parseBarcode } from './barcode'
import { whatsappNumber } from './whatsapp'

describe('parseBarcode', () => {
  it('leaves a plain barcode alone', () => {
    expect(parseBarcode(' 8901234567890 ')).toEqual({ code: '8901234567890' })
    expect(parseBarcode('B42')).toEqual({ code: 'B42' })
  })
  it('reads batch and expiry from a medicine pack code', () => {
    const expected = { code: '08901234567890', batch: 'AB12', expiry: '2027-02-28' }
    expect(parseBarcode('(01)08901234567890(17)270200(10)AB12(21)X9')).toEqual(expected)
    expect(parseBarcode(']d201089012345678901727020010AB12\u001d21X9')).toEqual(expected)
  })
  it('keeps the last field when nothing follows it', () => {
    expect(parseBarcode('010890123456789010LOT-7').batch).toBe('LOT-7')
  })
})

it('treats padded product codes as the same product', () => {
  expect(comparableBarcode('08901234567890')).toBe(comparableBarcode('8901234567890'))
  expect(comparableBarcode('b42')).toBe('B42')
})

it('draws a barcode that starts and ends with a bar', () => {
  const { path, width } = barcodePath('B42')
  // Start, three characters, check digit, then the 13-wide stop.
  expect(width).toBe(11 * 5 + 13)
  expect(path.startsWith('M0 0')).toBe(true)
  expect(path).toContain(`M${width - 1} 0`)
})

it('makes a WhatsApp number', () => {
  expect(whatsappNumber('098765 43210')).toBe('919876543210')
  expect(whatsappNumber('+91 98765-43210')).toBe('919876543210')
  expect(whatsappNumber('12345')).toBeNull()
})

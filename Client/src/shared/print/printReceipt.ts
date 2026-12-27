import { createElement } from 'react'
import { rollWidthMm, type PrintFormat } from './printFormat'
import { printPages } from './printPages'
import { Receipt, type ReceiptData } from './Receipt'

/** Sends a receipt to the thermal printer. */
export function printReceipt(format: PrintFormat, data: ReceiptData): Promise<void> {
  return printPages(createElement(Receipt, { format, data }), { widthMm: rollWidthMm(format) })
}

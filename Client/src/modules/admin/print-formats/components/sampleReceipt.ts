import type { ReceiptData } from '@shared/print'

export const SAMPLE_RECEIPT: ReceiptData = {
  billNo: 'SAMPLE-0001',
  details: [['Bill', 'SAMPLE-0001'], ['Date', '01 Jan 2026, 10:30 am'], ['Customer', 'Sample Name']],
  lines: [
    { name: 'Sample tablet 650mg', note: 'Batch AB12 · 10 x 2.16', amount: '21.55' },
    { name: 'Sample syrup 100ml', note: 'Batch CD34 · 1 x 95.00', amount: '95.00' },
  ],
  totals: [{ label: 'GST included', value: '5.55' }, { label: 'Total', value: '117.00', strong: true }],
  payable: 117,
}

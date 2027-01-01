/** The reports of the Factory. The names and places are in `shared/utils/reportMenus.ts`. */
import { factoryApi } from '@shared/api/factoryApi'
import { defineReport, sumOf, words, type ReportColumn, type ReportContent, type ReportDefinition, type ReportSource } from '@shared/reports'
import type { BillRow, FactoryReports } from '../billTypes'
import { billTotals, costOfOne, profitOf, profitPercent } from '../billSums'
import { documentStatus } from '../components/documentLinks'
import { allRows } from '../factoryQueries'
import type { DocumentKindKey, FactoryDocumentRow, FactoryStockRow, ItemKind, OpenWages } from '../factoryTypes'

const BILLS: ReportSource<FactoryReports['bills']> = { name: 'bills', period: 'range', load: ({ from, to }) => factoryApi.report('bills', { from, to }) }
const COSTS: ReportSource<FactoryReports['costs']> = { name: 'costs', period: 'range', load: ({ from, to }) => factoryApi.report('costs', { from, to }) }
const WAGES: ReportSource<OpenWages> = { name: 'wages', period: 'day', load: ({ to }) => factoryApi.wages({ to }) }
const stockOf = (kind: ItemKind): ReportSource<FactoryStockRow[]> => ({ name: `stock-${kind}`, period: 'now', load: () => allRows((paging) => factoryApi.stock({ kind, ...paging })) })
const openPapers = (kind: DocumentKindKey): ReportSource<FactoryDocumentRow[]> => ({
  name: `open-${kind}`,
  period: 'now',
  load: () => allRows((paging) => factoryApi.documents(kind, { status: 'open', ...paging })),
})

const TAX: ReportColumn[] = [
  { key: 'taxable', header: 'Taxable', type: 'money', total: true },
  { key: 'cgst', header: 'CGST', type: 'money', total: true },
  { key: 'sgst', header: 'SGST', type: 'money', total: true },
  { key: 'igst', header: 'IGST', type: 'money', total: true },
]

/** Bills of one side. A credit note takes money back, and a cancelled bill counts as nothing but keeps its number in the list. */
function billTable(bills: BillRow[], party: string, number: (bill: BillRow) => string | null): ReportContent['tables'] {
  return [{
    columns: [
      { key: 'date', header: 'Date', type: 'date' },
      { key: 'no', header: 'Bill' },
      { key: 'party', header: party },
      { key: 'gstin', header: 'GSTIN' },
      ...TAX,
      { key: 'total', header: 'Total', type: 'money', total: true },
    ],
    rows: bills.map((bill) => {
      const sign = bill.is_cancelled ? 0 : bill.type === 'credit_note' ? -1 : 1
      const kind = bill.is_cancelled ? ' (cancelled)' : bill.type === 'credit_note' ? ' (credit note)' : ''
      return {
        date: bill.date, no: `${number(bill) ?? ''}${kind}`, party: bill.party, gstin: bill.gstin,
        taxable: sign * bill.taxable, cgst: sign * bill.cgst, sgst: sign * bill.sgst, igst: sign * bill.igst, total: sign * bill.total,
      }
    }),
  }]
}

function stockReport(kind: ItemKind): ReportDefinition {
  const isProduct = kind === 'article'
  return defineReport<FactoryStockRow[]>({
    source: stockOf(kind),
    build: (rows) => {
      // The server leaves the value out for people who may not see costs.
      const hasValue = rows.some(({ value }) => value !== undefined)
      return {
        summary: [
          { label: isProduct ? 'Products' : 'Materials', value: rows.length, type: 'count' },
          { label: 'Low or none left', value: rows.filter(({ is_low, qty }) => is_low || qty === 0).length, type: 'count' },
          ...(hasValue ? [{ label: 'Value', value: sumOf(rows, ({ value }) => value ?? 0), type: 'money' as const }] : []),
        ],
        tables: [{
          columns: [
            { key: 'name', header: isProduct ? 'Product' : 'Material' },
            { key: 'code', header: 'Code' },
            ...(isProduct ? [{ key: 'sizes', header: 'Sizes' }] : [{ key: 'category', header: 'Category' }]),
            { key: 'qty', header: 'In stock', type: 'count' as const },
            { key: 'unit', header: 'Unit' },
            { key: 'away', header: isProduct ? 'Being made' : 'With job workers', type: 'count' as const },
            ...(isProduct ? [] : [{ key: 'on_order', header: 'On order', type: 'count' as const }, { key: 'reorder', header: 'Reorder level', type: 'count' as const }]),
            ...(hasValue ? [{ key: 'value', header: 'Value', type: 'money' as const, total: true }] : []),
          ],
          rows: rows.map((row) => ({ name: row.name, code: row.code, sizes: row.sizes, category: row.category, qty: row.qty, unit: row.unit, away: row.in_progress, on_order: row.on_order, reorder: row.reorder_level, value: row.value })),
        }],
      }
    },
  })
}

function openReport(kind: DocumentKindKey, names: { paper: string; party: string; progress: string }): ReportDefinition {
  return defineReport<FactoryDocumentRow[]>({
    source: openPapers(kind),
    build: (rows) => {
      const hasAmount = rows.some(({ total_amount }) => total_amount !== undefined)
      return {
        summary: [
          { label: 'Open', value: rows.length, type: 'count' },
          { label: 'Late', value: rows.filter(({ is_late }) => is_late).length, type: 'count' },
        ],
        tables: [{
          columns: [
            { key: 'no', header: names.paper },
            { key: 'date', header: 'Date', type: 'date' },
            { key: 'due', header: 'Due', type: 'date' },
            { key: 'party', header: names.party },
            { key: 'qty', header: 'Quantity', type: 'count', total: true },
            { key: 'progress', header: names.progress, type: 'percent' },
            { key: 'status', header: 'Status' },
            ...(hasAmount ? [{ key: 'amount', header: 'Amount', type: 'money' as const, total: true }] : []),
          ],
          rows: rows.map((row) => ({ no: row.doc_no, date: row.doc_date, due: row.due_date, party: row.party, qty: row.total_qty, progress: Math.floor(row.progress), status: documentStatus(row).label, amount: row.total_amount })),
        }],
      }
    },
  })
}

export const FACTORY_REPORTS = {
  sales: defineReport({
    source: BILLS,
    build: ({ bills }) => {
      const totals = billTotals(bills)
      return {
        summary: [
          { label: 'Sales without GST', value: totals.sales, type: 'money' },
          { label: 'GST charged', value: totals.gstCharged, type: 'money' },
        ],
        tables: billTable(bills.filter(({ type }) => type !== 'purchase_invoice'), 'Customer', ({ no }) => no),
        note: 'Credit notes are taken off. Cancelled bills stay in the list with nothing in them.',
      }
    },
  }),
  purchases: defineReport({
    source: BILLS,
    build: ({ bills }) => ({
      summary: [{ label: 'GST paid', value: billTotals(bills).gstPaid, type: 'money' }],
      tables: billTable(bills.filter(({ type }) => type === 'purchase_invoice'), 'Supplier', ({ reference_no, no }) => reference_no ?? no),
    }),
  }),
  hsn: defineReport({
    source: BILLS,
    build: ({ hsn }) => ({
      tables: [{
        columns: [
          { key: 'hsn', header: 'HSN' },
          { key: 'gst_rate', header: 'GST %', type: 'percent' },
          { key: 'qty', header: 'Quantity', type: 'count' },
          { key: 'unit', header: 'Unit' },
          ...TAX,
        ],
        rows: hsn.map(({ hsn: code, gst_rate, qty, unit, taxable, cgst, sgst, igst }) => ({ hsn: code || 'Not entered', gst_rate, qty, unit, taxable, cgst, sgst, igst })),
      }],
      note: 'Sales bills without credit notes and cancelled bills.',
    }),
  }),
  costs: defineReport({
    source: COSTS,
    build: ({ made }) => ({
      tables: [{
        columns: [
          { key: 'no', header: 'Work order' },
          { key: 'article', header: 'Product' },
          { key: 'finished', header: 'Finished', type: 'count', total: true },
          { key: 'rejected', header: 'Rejected', type: 'count', total: true },
          { key: 'material', header: 'Material', type: 'money', total: true },
          { key: 'wages', header: 'Wages', type: 'money', total: true },
          { key: 'job_work', header: 'Job work', type: 'money', total: true },
          { key: 'cost', header: 'Total cost', type: 'money', total: true },
          { key: 'one', header: 'Cost of one', type: 'money' },
        ],
        rows: made.map((row) => ({ no: row.doc_no, article: row.article, finished: row.finished, rejected: row.rejected, material: row.material, wages: row.wages, job_work: row.job_work, cost: row.material + row.wages + row.job_work, one: costOfOne(row) || null })),
      }],
    }),
  }),
  profit: defineReport({
    source: COSTS,
    build: ({ sold }) => ({
      summary: [
        { label: 'Sales', value: sumOf(sold, ({ sales }) => sales), type: 'money' },
        { label: 'Cost', value: sumOf(sold, ({ cost }) => cost), type: 'money' },
        { label: 'Profit', value: sumOf(sold, profitOf), type: 'money' },
      ],
      tables: [{
        columns: [
          { key: 'name', header: 'Product' },
          { key: 'code', header: 'Code' },
          { key: 'qty', header: 'Sold', type: 'count' },
          { key: 'unit', header: 'Unit' },
          { key: 'sales', header: 'Sales', type: 'money', total: true },
          { key: 'cost', header: 'Cost', type: 'money', total: true },
          { key: 'profit', header: 'Profit', type: 'money', total: true },
          { key: 'percent', header: 'Profit %', type: 'percent' },
        ],
        rows: sold.map((row) => ({ name: row.name, code: row.code, qty: row.qty, unit: row.unit, sales: row.sales, cost: row.cost, profit: profitOf(row), percent: profitPercent(row) })),
      }],
      note: 'Cost is material, wages and job work. Rent, power and office costs are in Accounts.',
    }),
  }),
  materials: stockReport('material'),
  products: stockReport('article'),
  orders: openReport('sales_order', { paper: 'Order', party: 'Customer', progress: 'Sent' }),
  'work-orders': openReport('work_order', { paper: 'Work order', party: 'For', progress: 'Finished' }),
  'job-work': openReport('jobwork_out', { paper: 'Challan', party: 'Job worker', progress: 'Back' }),
  wages: defineReport({
    source: WAGES,
    build: ({ workers, work }) => {
      const people = workers.filter(({ pieces, piece_pay }) => pieces !== 0 || piece_pay !== 0)
      const names = new Map(workers.map(({ id, name }) => [id, name]))
      return {
        summary: [
          { label: 'Workers', value: people.length, type: 'count' },
          { label: 'To pay', value: sumOf(people, ({ piece_pay }) => piece_pay), type: 'money' },
        ],
        tables: [
          {
            title: 'By worker',
            columns: [
              { key: 'name', header: 'Worker' },
              { key: 'code', header: 'Code' },
              { key: 'pieces', header: 'Pieces', type: 'count', total: true },
              { key: 'pay', header: 'Piece wages', type: 'money', total: true },
            ],
            rows: people.map(({ name, code, pieces, piece_pay }) => ({ name, code, pieces, pay: piece_pay })),
          },
          {
            title: 'The work',
            columns: [
              { key: 'date', header: 'Date', type: 'date' },
              { key: 'worker', header: 'Worker' },
              { key: 'paper', header: 'Paper' },
              { key: 'article', header: 'Product' },
              { key: 'stage', header: 'Stage' },
              { key: 'pieces', header: 'Pieces', type: 'count', total: true },
              { key: 'pay', header: 'Wages', type: 'money', total: true },
            ],
            rows: work.map(({ date, worker_id, doc_no, article, stage, pieces, pay }) => ({ date, worker: names.get(worker_id), paper: doc_no, article, stage: words(stage), pieces, pay })),
          },
        ],
        note: 'Work that is not on a wage sheet yet. Day wages, advances and extra pay are added on the wage sheet.',
      }
    },
  }),
}
